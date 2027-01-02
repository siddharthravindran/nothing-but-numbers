
(function(){
  var tab=document.getElementById('ask-tab'); if(!tab) return;
  var q=document.getElementById('ask-q'), go=document.getElementById('ask-go'), body=document.getElementById('ask-body');
  // Measurement (Muse, Dec 20): a random reader ID kept in this browser (no account, no personal data), a random ID
  // per tab, and how each question started. ?nocount marks this browser as the site's own, left out of every count.
  function rid(){ return (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)+Date.now()); }
  var ls={get:function(k){try{return localStorage.getItem(k);}catch(e){return null;}},set:function(k,v){try{localStorage.setItem(k,v);}catch(e){}}};
  if(/[?&]nocount\b/.test(location.search)) ls.set('nbn_self','1');
  var anon=ls.get('nbn_anon'); if(!anon){ anon=rid(); ls.set('nbn_anon',anon); }
  var sess; try{ sess=sessionStorage.getItem('nbn_sess'); if(!sess){ sess=rid(); sessionStorage.setItem('nbn_sess',sess); } }catch(e){ sess=rid(); }
  var self=ls.get('nbn_self')==='1', prev=null, hist=[], lastSaid='', opened=false, busy=false, loader=null;
  // the chat survives a reload (Muse, Dec 27): this tab's questions on this page, kept in the tab only (sessionStorage,
  // gone when the tab closes, never sent anywhere), redrawn from the spec, so no new model calls
  var CK='nbn_chat:'+location.pathname, restoring=false, restored=false;
  function ss(k,v){ try{ if(v===undefined) return JSON.parse(sessionStorage.getItem(k)||'null'); sessionStorage.setItem(k,JSON.stringify(v)); }catch(e){ return null; } }
  function keep(turn){ if(restoring) return; var a=ss(CK)||[]; a.push(turn); ss(CK,a.slice(-8)); }
  function beacon(type,extra){ try{ var b=JSON.stringify(Object.assign({type:type,anon_id:anon,session_id:sess,self:self,page:location.pathname},extra||{}));
    if(tab.hasAttribute('data-live')) navigator.sendBeacon(tab.getAttribute('data-endpoint')+'/event', new Blob([b],{type:'text/plain'})); }catch(e){} }
  // once a day per browser, on any page: counts readers who come back (Dec 25). The same random ID; nothing else is sent.
  try{ var vday=new Date().toLocaleDateString('en-CA',{timeZone:'America/Los_Angeles'}); if(ls.get('nbn_visit')!==vday){ ls.set('nbn_visit',vday);
    // where this visit came from: the referring site's name only (x.com, google, none), never the full link (Dec 25)
    var rh=''; try{ rh=document.referrer?new URL(document.referrer).hostname.replace(/^www\./,''):''; }catch(e){}
    var ref=!rh?'none':/nothingbutnumbers/.test(rh)?'site':/(^|\.)(t\.co|x\.com|twitter\.com)$/.test(rh)?'x.com':/(^|\.)google\./.test(rh)?'google':rh;
    beacon('visit',{ref:ref}); } }catch(e){}
  function grow(){ if(!q.offsetParent){ go.disabled=!q.value.trim(); return; } q.style.height='auto'; q.style.height=Math.min(q.scrollHeight,140)+'px'; go.disabled=busy||!q.value.trim(); }
  function set(open){ tab.classList.toggle('open',open); document.getElementById('ask-open').setAttribute('aria-expanded',open);
    if(!restoring) ss(CK+':open',!!open);
    if(open&&!restored){ restored=true; restore(); }
    if(open){ grow(); if(!opened){ opened=true; beacon('open'); if(tab.hasAttribute('data-live')) answer().then(function(){ window.NBNAsk.warm&&window.NBNAsk.warm(); }).catch(function(){}); } } if(open&&window.innerWidth>600) setTimeout(function(){q.focus();},50); }
  document.getElementById('ask-open').onclick=function(){set(true);};
  document.getElementById('ask-min').onclick=function(){set(false);};
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&tab.classList.contains('open')) set(false); });
  q.addEventListener('input',grow);
  q.addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); send('typed'); } });
  document.getElementById('ask-ex').onclick=function(){ body.classList.toggle('ex'); if(body.classList.contains('ex')) body.scrollTop=0; };
  var EX=[];
  tab.querySelectorAll('.ask-chip').forEach(function(b){ var sp=null; try{ sp=JSON.parse(b.getAttribute('data-spec')||'null'); }catch(e){}
    var t=b.getAttribute('data-q'); EX.push({q:t,spec:sp});
    b.onclick=function(){ if(sp){ local(t,sp,'example'); return; } q.value=t; send('example'); }; });
  // question buttons on the page itself (data-ask, optional data-spec): open Ask and ask it (Dec 25, Contracts page)
  document.querySelectorAll('[data-ask]').forEach(function(b){ if(tab.contains(b)) return; var sp=null; try{ sp=JSON.parse(b.getAttribute('data-spec')||'null'); }catch(e){}
    var t=b.getAttribute('data-ask'); b.onclick=function(ev){ ev.preventDefault(); set(true); if(sp){ local(t,sp,'page'); return; } q.value=t; send('page'); }; });
  body.addEventListener('click',function(e){ var a=e.target.closest&&e.target.closest('a'); if(a&&body.contains(a)&&a.closest('.ans')) beacon('source',{href:a.getAttribute('href')}); });
  // question buttons inside an answer (data-ask, optional data-spec), e.g. each team in the every-team play types table (Dec 30)
  body.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-ask]'); if(!b||!body.contains(b)||busy) return; e.preventDefault();
    var sp=null; try{ sp=JSON.parse(b.getAttribute('data-spec')||'null'); }catch(x){} var t=b.getAttribute('data-ask');
    if(sp){ local(t,sp,'answer'); return; } q.value=t; send('answer'); });
  function say(text,cls){ var d=document.createElement('div'); d.className='ask-msg '+cls; d.textContent=text;
    body.appendChild(d); return d; }
  function show(d){ var top=d.offsetTop-body.offsetTop-8, fit=d.offsetHeight+16<=body.clientHeight;   // the chat scrolls, never the page
    body.scrollTop=Math.max(0, fit ? top+d.offsetHeight+16-body.clientHeight : top); }   // all of it if it fits (follow-up buttons too), else its top
  // share an answer (Muse Rockets, Dec 29: no way to copy or share one): a link that asks the same question on this page
  function shareBtn(d,t){ try{ var u=location.origin+location.pathname+'?ask='+encodeURIComponent(t).replace(/%20/g,'+');
    var b=document.createElement('button'); b.type='button'; b.className='ask-share'; b.textContent='↗ Share this answer';
    b.onclick=function(){ beacon('share',{}); var ok=function(){ b.textContent='Link copied'; setTimeout(function(){ b.textContent='↗ Share this answer'; },1800); };
      if(navigator.share&&/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)){ navigator.share({title:t,url:u}).catch(function(){}); return; }
      if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(ok,function(){ prompt('Copy this link:',u); });
      else prompt('Copy this link:',u); };
    d.appendChild(b); }catch(e){} }
  // a button is a plain question (sent to the Worker) or carries its own spec (drawn here: instant, free, no Claude)
  function chips(d,list,entry,wrap){ if(!list||!list.length) return; var w=document.createElement('div'); w.className='ask-follow';
    list.forEach(function(x){ var label=typeof x==='string'?x:x.q, spec=typeof x==='string'?null:x.spec;
      var b=document.createElement('button'); b.type='button'; b.textContent=label;
      b.onclick=function(){ if(spec){ local(label,spec,entry); return; } q.value=wrap?wrap(label):label; send(entry); }; w.appendChild(b); }); d.appendChild(w); }
  function answer(){ if(!loader) loader=new Promise(function(ok,no){ var s=document.createElement('script'); s.src='/ask/answer.js'; s.onload=ok; s.onerror=no; document.head.appendChild(s); }); return loader; }
  var EP=tab.getAttribute('data-endpoint');
  // the free log of an answer drawn here (fast path) or a timeout: fired after the answer shows, never in its way
  function logLocal(t,spec,entry,ms,verdict){ try{ if(!tab.hasAttribute('data-live')) return;
    var b=JSON.stringify({question:t,spec:spec,entry:entry,ms:ms,verdict:verdict||'local',text:verdict?'':lastSaid,anon_id:anon,session_id:sess,self:self,page:location.pathname});
    navigator.sendBeacon(EP+'/local', new Blob([b],{type:'text/plain'})); }catch(e){} }
  function start(t){ q.value=''; busy=true; grow(); body.classList.add('used'); body.classList.remove('ex'); say(t,'you');
    var wait=say('','bot'); wait.innerHTML='<span class="ask-dots"><span></span><span></span><span></span></span>'; if(!pin) body.scrollTop=body.scrollHeight; return wait; }
  // a two-part question (Muse Rockets, Dec 29): the second part's wait and answer kept the first answer scrolled away.
  // pin = the first answer; while it's set, nothing jumps to the bottom, and the second answer leaves the first in view
  var chained=false, pin=null, pre=null;
  function done(){ busy=false; grow(); if(pin&&!chained) pin=null; }
  function draw(wait,t,spec,through,choices){
    return answer().then(function(){ return window.NBNAsk.render(spec,{through:through,question:t}); }).then(function(r){
      wait.className='ask-msg bot ans'; wait.innerHTML=r.html; keep({t:t,spec:spec,through:through||null,choices:choices||null});
      chips(wait,choices||[],'clarify'); chips(wait,r.options,'clarify',function(x){ return t+' (I mean '+x+')'; }); chips(wait,r.follow,'follow'); shareBtn(wait,t);
      if(prev&&prev.question){ hist.push(String(prev.question).slice(0,200)); hist=hist.slice(-3); } prev={question:t,spec:spec,earlier:hist.slice()};
      if(pin&&pin!==wait&&pin.isConnected){ var pq=pin.previousElementSibling||pin; body.scrollTop=Math.max(0,pq.offsetTop-body.offsetTop-8); pin=null; } else show(wait); done();
      // what the answer said, for the owner's log (Dec 24): the text only, capped, no personal data
      try{ var vp=wait.querySelector('.ask-verdict'), said=((vp?vp.innerText:wait.innerText)||'').replace(/\s+/g,' ').trim().slice(0,1200);
        lastSaid=said;     // a local answer sends it with its log row; a model answer's row is already logged, so send it now (Dec 27: share-link visitors left before a 1.5s beacon)
        if(said&&through&&!restoring) beacon('answer',{question:t,text:said}); }catch(e){}
      // a two-part question: the second part is asked next, by itself (once; its own answer can't chain another)
      if(spec&&spec.second&&!chained&&!restoring){ chained=true; pin=wait; setTimeout(function(){ q.value=spec.second; send('second'); },350); } else { chained=false; pin=null; } });
  }
  function local(t,spec,entry,choices){
    if(busy) return; if(entry!=='second') pin=null; var wait=start(t), t0=performance.now();
    draw(wait,t,spec,null,choices).then(function(){ logLocal(t,spec,entry,Math.round(performance.now()-t0)); })
      .catch(function(){ wait.textContent="Something went wrong drawing that. Try asking another way."; show(wait); done(); });
  }
  function send(entry){
    var t=q.value.trim(); if(!t||busy) return; if(entry!=='second') pin=null;
    if(!tab.hasAttribute('data-live')){ var w0=start(t); setTimeout(function(){ w0.textContent="Ask isn't open yet. It's coming soon: answers from this site's data, with the date and a link to the page."; show(w0); done(); },600); return; }
    // a bare player name is answered here: one match -> his card, several -> "which one?" (never picked silently).
    // So are the commonest whole questions (NBNAsk.route): two players compared, an award race, a team or player's last N games
    if(entry==='typed'||entry==='link'||entry==='hero'){ busy=true; answer().then(function(){ return window.NBNAsk.byName(t).then(function(m){ return m||window.NBNAsk.route(t); }); }).catch(function(){ return null; }).then(function(m){
      busy=false; if(m) local(t,m.spec,'name',m.choices); else model(t,entry); }); return; }
    model(t,entry);
  }
  function model(t,entry){
    var wait=start(t), t0=performance.now(), ctl=window.AbortController?new AbortController():null, over=false;
    // never silent: a note at 3 seconds, and an honest stop at 12 with examples that answer instantly
    // the shape of an answer straight away, so a slow one doesn't look stuck
    wait.innerHTML='<span class="ask-sk" role="status"><span class="ask-slow" style="margin:0">Looking it up…</span><i style="width:92%"></i><i style="width:74%"></i><i style="width:58%"></i></span>'; if(!pin) body.scrollTop=body.scrollHeight;
    // name what it's looking up, when the question says (Dec 25): a wait feels shorter when you can see it's on your question
    try{ if(window.NBNAsk&&window.NBNAsk.hint) window.NBNAsk.hint(t).then(function(h){ var s=wait.querySelector('.ask-sk .ask-slow'); if(h&&s&&s.textContent==='Looking it up…') s.textContent=h; }).catch(function(){}); }catch(e){}
    var slow=setTimeout(function(){ var s=wait.querySelector('.ask-sk .ask-slow'); if(s) s.textContent="Writing it up from our numbers, a few more seconds…"; },3000);
    var stop=setTimeout(function(){ over=true; if(ctl) ctl.abort(); clearTimeout(slow);
      wait.textContent="That took too long, sorry. Try one of these:"; chips(wait,EX,'example'); show(wait); done();
      logLocal(t,null,entry,Math.round(performance.now()-t0),'timeout'); },12000);
    answer();
    // a two-part question's second part was sent as soon as the first part's spec came back (Muse Rockets, Dec 29:
    // the two ran one after the other); use that reply instead of asking again
    var mine=entry==='second'&&pre&&pre.q===t?pre.p:null; if(entry==='second') pre=null;
    (mine||fetch(EP,{method:'POST',headers:{'Content-Type':'application/json'},signal:ctl?ctl.signal:undefined,
      body:JSON.stringify({question:t,page:location.pathname,previous:prev,anon_id:anon,session_id:sess,entry:entry||'typed',self:self})})
      .then(function(r){return r.json();}))
      .then(function(a){ if(over) return; clearTimeout(slow); clearTimeout(stop);
        if(a&&a.spec&&a.spec.second&&entry!=='second'&&!restoring){ var sq=a.spec.second;
          pre={q:sq,p:fetch(EP,{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({question:sq,page:location.pathname,previous:{question:t,spec:a.spec,earlier:(prev&&prev.question?hist.concat([String(prev.question).slice(0,200)]):hist).slice(-3)},anon_id:anon,session_id:sess,entry:'second',self:self})})
            .then(function(r){return r.json();})}; pre.p.catch(function(){ pre=null; }); }
        if(!a.spec){ wait.textContent=a.text||a.detail||"I couldn't answer that. Try asking another way."; if(a.text) keep({t:t,text:a.text}); if(a.why==='day'||a.error==='budget') chips(wait,EX,'example'); show(wait); done(); return; }
        return draw(wait,t,a.spec,a.through).then(function(){
          if(a.left!=null&&a.left<=5){ var n=document.createElement('p'); n.className='ask-left'; n.textContent=(a.left?a.left+' typed question'+(a.left===1?'':'s')+' left today.':"That was today's last typed question.")+' Example questions don’t count.'; wait.appendChild(n); show(wait); }
          beacon('shown',{ms:Math.round(performance.now()-t0),entry:entry||'typed',cached:!!a.cached}); });
      })
      .catch(function(){ if(over) return; clearTimeout(slow); clearTimeout(stop); wait.textContent="Ask couldn't be reached. Try again in a minute."; show(wait); done(); });
  }
  function restore(){ var turns=ss(CK)||[]; if(!turns.length||!tab.hasAttribute('data-live')) return;
    body.classList.add('used'); body.classList.remove('ex');
    var slots=turns.map(function(x){ var you=say(x.t,'you'), w=say('','bot'); w.innerHTML='<span class="ask-dots"><span></span><span></span><span></span></span>'; return {x:x,you:you,w:w}; });
    restoring=true; busy=true; grow();
    // an answer kept from before the nightly redraws with today's numbers, so say so (Muse, Dec 29: restored answers
    // "changed" after a reload)
    var now=fetch('/ask/manifest.json',{cache:'no-cache'}).then(function(r){ return r.json(); }).then(function(m){ return m.through||null; }).catch(function(){ return null; });
    var md=function(d){ var x=String(d||'').split('-'); return x.length===3?['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+x[1]-1]+' '+(+x[2]):d; };
    slots.reduce(function(p,s){ return p.then(function(){
      if(s.x.text){ s.w.textContent=s.x.text; return; }
      return draw(s.w,s.x.t,s.x.spec,s.x.through,s.x.choices).then(function(){ return now.then(function(cur){
          if(cur&&s.x.through&&cur!==s.x.through){ var n=document.createElement('p'); n.className='ask-sub'; n.style.margin='0 0 8px';
            n.textContent='Updated with the latest numbers (games through '+md(cur)+'); this was first answered with games through '+md(s.x.through)+'.'; s.w.insertBefore(n,s.w.firstChild); } }); })
        .catch(function(){ s.you.remove(); s.w.remove(); }); }); }, Promise.resolve())
      .then(function(){ restoring=false; busy=false; grow(); var last=slots[slots.length-1]; if(last&&last.w.isConnected) show(last.w); else body.scrollTop=body.scrollHeight; });
  }
  document.getElementById('ask-form').onsubmit=function(e){ e.preventDefault(); send('typed'); };
  // the home page's Ask box (Jan 2, 2027) asks through here: a spec is drawn here, free; typed text is routed like the panel's
  window.NBNAskUI={ask:function(t,sp,entry){ t=String(t||'').trim(); if(!t) return; set(true); if(sp){ local(t,sp,entry||'hero'); return; } q.value=t; send(entry||'hero'); }};
  document.dispatchEvent(new Event('nbn-ask-ready'));
  grow();
  if(ss(CK+':open')&&(ss(CK)||[]).length) set(true);
  // a shared link that asks a question for you: nothingbutnumbers.net/?ask=Are+the+Knicks+still+a+playoff+team (Dec 24).
  // The address is cleaned right away so a reload doesn't ask again; the same first question the same day is free (cache).
  try{ var sq=new URLSearchParams(location.search).get('ask');
    if(sq&&tab.hasAttribute('data-live')){ sq=sq.trim().slice(0,200);
      if(history.replaceState){ var u=new URL(location.href); u.searchParams.delete('ask'); history.replaceState(null,'',u.pathname+(u.search||'')+u.hash); }
      if(sq) setTimeout(function(){ set(true); q.value=sq; send('link'); },400); } }catch(e){}
})();
