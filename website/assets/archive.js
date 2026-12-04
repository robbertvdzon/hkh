const results=document.querySelector('#results');
const archive=document.querySelector('#archive');
function element(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
async function request(path,options){
  const r=await fetch(apiUrl(path),{credentials:"include",...options}); if(!r.ok)throw Error('Het archief is tijdelijk niet bereikbaar. Probeer het later opnieuw.');
  return await r.json();
}
async function search(query,page=0){
  const data=await request('/api/collections/search?'+new URLSearchParams({q:query,page:String(page)}));
  results.replaceChildren(element('h2',data.total+' resultaten'));
  for(const item of data.items){
    const row=document.createElement('details');
    row.append(element('summary',item.title||item.ident),element('p',item.description||''));
    row.addEventListener('toggle',async()=>{
      if(!row.open||row.dataset.loaded)return;
      try{
        const detail=await request('/api/collections/'+encodeURIComponent(item.collection)+'/'+encodeURIComponent(item.ident));
        for(const [field,value] of Object.entries(detail.fields||{})) row.append(element('p',field+' · '+value));
        if(detail.imageUrl){const img=document.createElement('img');img.className='cover';img.src=detail.imageUrl;img.alt=item.title;row.append(img);}
        if(detail.pdfUrl){const link=element('a','Open het document');link.href=detail.pdfUrl;row.append(link);}
        row.dataset.loaded='1';
      }catch(e){row.append(element('p',e.message));}
    });
    results.append(row);
  }
  for(const [label,next] of [['Vorige',page-1],['Volgende',page+1]]){
    if(next<0||next*data.pageSize>=data.total)continue;
    const button=element('button',label);
    button.onclick=()=>search(query,next).catch(e=>{results.textContent=e.message;});
    results.append(button);
  }
}
async function ask(question){
  let session=await request('/api/ai-search/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question})});
  while(true){
    const turn=session.turns.at(-1);
    if(turn.answerHtml){
      results.replaceChildren(element('h2',turn.title||'Antwoord'));
      const content=document.createElement('div');content.innerHTML=turn.answerHtml;
      if(turn.sourcesHtml){const section=document.createElement('details');section.append(element('summary','Bronnen bekijken'));const body=document.createElement('div');body.innerHTML=turn.sourcesHtml;section.append(body);content.append(section);}
      for(const link of content.querySelectorAll('a[href]')){
        const u=new URL(link.href,location.href);
        if(u.hash.startsWith('#/objecten/'))link.href='/archief/'+u.hash;
      }
      const pdf=element('a','Download antwoord als PDF');pdf.href=apiUrl('/api/ai-search/'+encodeURIComponent(turn.id)+'/export/pdf');
      results.append(content,pdf);return;
    }
    if(turn.errorMessage||['FAILED','CANCELLED'].includes(turn.status))throw Error(turn.errorMessage||'Het onderzoek is gestopt.');
    results.textContent=turn.progressMessage||'Het archief onderzoekt uw vraag…';
    await new Promise(resolve=>setTimeout(resolve,3000));
    session=await request('/api/ai-search/sessions/'+encodeURIComponent(session.id));
  }
}
archive.addEventListener('submit',async e=>{
  e.preventDefault();const buttons=archive.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
  results.textContent='Even geduld…';
  try{const q=archive.elements.q.value.trim();if(e.submitter?.value==='ai')await ask(q);else await search(q);}
  catch(error){results.textContent=error.message;}finally{buttons.forEach(b=>b.disabled=false);}
});

async function openObject(){
  if(!location.hash.startsWith('#/objecten/'))return;
  const path=location.hash.slice(2).split('?')[0].split('/');
  if(path.length!==3)return;
  try{
    const p=await request('/api/collections/'+path.slice(1).map(s=>encodeURIComponent(decodeURIComponent(s))).join('/'));
    results.replaceChildren(element('h2',p.title||p.ident),element('p',p.description||''));
    for(const [key,value] of Object.entries(p.fields||{}))results.append(element('p',key+' · '+value));
    if(p.imageUrl){const img=element('img');img.className='cover';img.src=apiUrl(p.imageUrl);img.alt=p.title;results.append(img);}
    if(p.pdfUrl){const a=element('a','Open het document');a.href=apiUrl(p.pdfUrl);results.append(a);}
    results.scrollIntoView();
  }catch(e){results.textContent=e.message;}
}
window.addEventListener('hashchange',openObject);openObject();
