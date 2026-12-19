let camera;

let monoPZ;
function monoProject(p,dim){if(dim===1)return[120+p[0]*55,250];if(dim===2)return[120+p[0]*55,410-p[1]*55];return[170+(p[0]-p[1])*.46*55,410-p[2]*55-(p[0]+p[1])*.23*55]}
function renderMonomial(){const svg=$('monoSvg');svg.replaceChildren();if(!DATA)return;const idx=Number($('asetSelect').value||0),rec=(DATA.collapsed_asets||[])[idx];if(!rec){$('asetMeta').textContent='No collapsed A-set available.';$('monoLegend').classList.add('hidden');return}const dim=DATA.collapsed_residues.length,pts=rec.points,pkeys=new Map(pts.map((p,i)=>[p.join(','),i])),xy=pts.map(p=>monoProject(p,dim)),s=monoPZ?.scale||1,inv=1/s,ages=pts.map(p=>charAge(monomialCharacter(p))),mn=Math.min(...ages),mx=Math.max(...ages),showAge=$('monoAges').checked,showCoords=$('monoCoords').checked,colorOn=$('monoColor').checked,textSize=Number($('monoTextSize').value||12),g=svgEl('g',{transform:monoPZ?.transform()||''});$('monoTextValue').value=String(textSize);svg.append(g);for(let i=0;i<pts.length;i++)for(let k=0;k<dim;k++){const q=pts[i].slice();q[k]++;const j=pkeys.get(q.join(','));if(j!==undefined)g.append(svgEl('line',{x1:xy[i][0],y1:xy[i][1],x2:xy[j][0],y2:xy[j][1],'class':'mono-edge'}))}for(let i=0;i<pts.length;i++){const[x,y]=xy[i],a=ages[i],chi=monomialCharacter(pts[i]),circle=svgEl('circle',{cx:x,cy:y,r:3.6*inv,'class':'mono-point',fill:ageColor(a,mn,mx,colorOn),'stroke-width':1.2*inv});const title=svgEl('title');title.textContent=`(${pts[i].join(', ')}) — character ${chi}, age ${a}`;circle.append(title);g.append(circle);if(showAge){const t=svgEl('text',{x,y:y-(textSize*.72)*inv,'text-anchor':'middle','class':'mono-age-label',fill:ageColor(a,mn,mx,colorOn),'font-size':textSize*inv,'stroke-width':Math.max(3,textSize*.34)*inv});t.textContent=String(a);g.append(t)}if(showCoords){const c=svgEl('text',{x,y:y+(textSize+5)*inv,'text-anchor':'middle','class':'mono-coord-label',fill:'#333','font-size':Math.max(8,textSize*.78)*inv,'stroke-width':Math.max(2.5,textSize*.28)*inv});c.textContent=`(${pts[i].join(',')})`;g.append(c)}}const cls=rec.coherent===true?'good':rec.coherent===false?'bad':'unknown',word=rec.coherent===true?'coherent':rec.coherent===false?'noncoherent':'coherence undetermined';$('asetMeta').innerHTML=`A-set ${idx+1}/${DATA.collapsed_asets.length}; three presentation residue axes (${DATA.collapsed_residues.join(', ')}); <span class="status ${cls}">${word}</span>. Each displayed age is the age of the cyclic character represented by that monomial. Labels remain fixed-size while zooming.`;$('monoLegend').innerHTML=legendHtml(mn,mx);$('monoLegend').classList.toggle('hidden',!colorOn)}
function populateAsets(){const sel=$('asetSelect'),old=Number(sel.value||0);sel.replaceChildren();const arr=DATA?.collapsed_asets||[];arr.forEach((rec,i)=>{const o=document.createElement('option');o.value=i;o.textContent=`A-set ${i+1} — ${rec.coherent===true?'coherent':rec.coherent===false?'noncoherent':'unknown'}`;sel.append(o)});if(arr.length)sel.value=String(Math.min(old,arr.length-1));renderMonomial()}
let BROWSER_N=null; // stores selected d for backward DOM-id compatibility
let BROWSER_GROUPS=[];
let BROWSER_READY=false;
async function initDatabaseBrowser(){
 if(EMBEDDED){$('databaseBrowserPanel').classList.add('hidden');return}
 try{
  const resp=await fetch('/api/catalog'),d=await resp.json();if(!resp.ok)throw new Error(d.error||resp.statusText);
  const nList=$('dbNList');nList.replaceChildren();
  for(const item of d.d_values){const o=document.createElement('option');o.value=String(item.d);o.textContent=`d=${item.d} — ${item.count} groups`;nList.append(o)}
  nList.addEventListener('change',()=>loadBrowserN(Number(nList.value)));
  $('dbGroupList').addEventListener('change',()=>{const key=$('dbGroupList').value;if(!key)return;loadGroup(key.split(',').map(Number))});
  const initial=Number($('d').value)||d.d_values[0]?.d;await loadBrowserN(initial);BROWSER_READY=true;
 }catch(e){$('dbBrowserStatus').textContent=String(e.message||e)}
}
async function loadBrowserN(d){
 if(EMBEDDED)return;BROWSER_N=Number(d);$('dbNList').value=String(BROWSER_N);$('dbBrowserStatus').textContent=`loading d=${BROWSER_N}…`;
 const resp=await fetch('/api/groups?'+new URLSearchParams({d:BROWSER_N})),data=await resp.json();if(!resp.ok){$('dbBrowserStatus').textContent=data.error||resp.statusText;return}
 BROWSER_GROUPS=data.groups||[];$('dbGroupHeading').textContent=`d=${BROWSER_N} — ${BROWSER_GROUPS.length} canonical groups`;$('dbBrowserStatus').textContent='select a group to load it';
 const list=$('dbGroupList');list.replaceChildren();BROWSER_GROUPS.forEach((g,i)=>{const[d,r,n,m,k,a,b,c]=g,o=document.createElement('option');o.value=g.join(',');const parts=[];if(n)parts.push(`${a}^${n}`);if(m)parts.push(`${b}^${m}`);if(k)parts.push(`${c}^${k}`);o.textContent=`#${i+1}   1/${r}(${parts.join(', ')})   [${n},${m},${k},${a},${b},${c}]`;list.append(o)});highlightBrowserGroup();
}
function highlightBrowserGroup(){if(!DATA||EMBEDDED)return;const stored=DATA.stored_group||[],d=Number(stored[0]);if(BROWSER_N!==d)return;const list=$('dbGroupList'),key=stored.join(',');list.value=key;list.selectedOptions?.[0]?.scrollIntoView({block:'nearest'})}
async function syncBrowserToCurrentGroup(){if(!DATA||EMBEDDED||!BROWSER_READY)return;const d=Number(DATA.stored_group?.[0]);if(BROWSER_N!==d)await loadBrowserN(d);highlightBrowserGroup()}
function renderAll(){renderProjection();camera?.render();populateAsets();updateNavigation();highlightBrowserGroup()}
function groupDisplay(g){const[d,r,n,m,k,a,b,c]=g,parts=[];if(n)parts.push(`${a}^${n}`);if(m)parts.push(`${b}^${m}`);if(k)parts.push(`${c}^${k}`);return`1/${r}(${parts.join(', ')})`}
function showMeta(){if(!DATA)return;const stored=DATA.stored_group||[],nav=DATA.navigation||{},res=DATA.result||{},fam=DATA.family_id!=null?` Family ID <b>${DATA.family_id}</b>.`:'';const eq=DATA.equivalence||{},red=eq.non_effective_reduced?` Input reduced from r=${eq.input_r} to effective r=${eq.effective_r}.`:'';$('lookupStatus').textContent=`found ${groupDisplay(stored)}`;$('meta').innerHTML=`Stored canonical group <b>${groupDisplay(stored)}</b>; d=<b>${stored[0]}</b>; blocks <b>(${stored.slice(2,5).join(', ')})</b>; residues <b>(${stored.slice(5,8).join(', ')})</b>; support size <b>${DATA.support_size??'—'}</b>.${red} Terminal collapsed A-sets: <b>${res.terminal_downsets??'—'}</b>.${res.affine_pieces==null?'':` Expanded affine pieces: <b>${res.affine_pieces}</b>.`}${fam}${nav.within_d_index?` Canonical d=${stored[0]} group <b>#${nav.within_d_index}</b> of ${nav.within_d_count}.`:''}`}
async function loadGroup(groupOverride=null){if(EMBEDDED){DATA=EMBEDDED;showMeta();renderAll();return}if(groupOverride)setGroupInputs(groupOverride);const g=['d','r','n','m','k','a','b','c'].map(id=>Number($(id).value));$('lookupStatus').textContent='Loading geometry…';try{const names=['d','r','n','m','k','a','b','c'],params={};names.forEach((name,i)=>params[name]=g[i]);const q=new URLSearchParams(params),resp=await fetch('/api/group?'+q),data=await resp.json();if(!resp.ok)throw new Error(data.error||resp.statusText);DATA=data;DATA.collapsed_asets=[];DATA.collapsed_residues=[];setGroupInputs(DATA.stored_group);await syncBrowserToCurrentGroup();showMeta();renderProjection();camera?.render();updateNavigation();$('asetMeta').textContent='Loading stored collapsed A-sets…';const ar=await fetch('/api/asets?'+new URLSearchParams(Object.fromEntries(names.map((name,i)=>[name,DATA.stored_group[i]])))),ad=await ar.json();if(!ar.ok)throw new Error(ad.error||ar.statusText);DATA.collapsed_asets=ad.collapsed_asets||[];DATA.collapsed_residues=ad.collapsed_residues||[];DATA.family_residues=ad.family_residues||[];$('meta').innerHTML+=` Collapsed A-sets loaded: <b>${DATA.collapsed_asets.length}</b>.`;populateAsets()}catch(e){$('lookupStatus').textContent='';$('meta').innerHTML=`<div class="error">${String(e.message||e)}</div>`}}
async function jumpByIndex(){if(EMBEDDED)return;const d=Number($('d').value),index=Number($('nGroupIndex').value);try{const resp=await fetch('/api/by-index?'+new URLSearchParams({d,index})),data=await resp.json();if(!resp.ok)throw new Error(data.error||resp.statusText);await loadGroup(data.group)}catch(e){$('meta').innerHTML=`<div class="error">${String(e.message||e)}</div>`}}
$('queryForm').addEventListener('submit',e=>{e.preventDefault();loadGroup()});$('prevGroup').addEventListener('click',()=>DATA?.navigation?.previous_group&&loadGroup(DATA.navigation.previous_group));$('nextGroup').addEventListener('click',()=>DATA?.navigation?.next_group&&loadGroup(DATA.navigation.next_group));$('jumpIndex').addEventListener('click',jumpByIndex);$('nGroupIndex').addEventListener('keydown',e=>{if(e.key==='Enter')jumpByIndex()});$('projCoords').addEventListener('change',renderProjection);$('projColor').addEventListener('change',renderProjection);$('projTextSize').addEventListener('input',renderProjection);$('rawTool').addEventListener('change',()=>camera.render());$('rawCoords').addEventListener('change',()=>camera.render());$('rawColor').addEventListener('change',()=>camera.render());$('rawSurface').addEventListener('change',()=>camera.render());$('rawTextSize').addEventListener('input',()=>camera.render());$('asetSelect').addEventListener('change',renderMonomial);$('monoAges').addEventListener('change',renderMonomial);$('monoCoords').addEventListener('change',renderMonomial);$('monoColor').addEventListener('change',renderMonomial);$('monoTextSize').addEventListener('input',renderMonomial);$('projReset').addEventListener('click',()=>projPZ.reset());$('rawReset').addEventListener('click',()=>camera.reset());$('monoReset').addEventListener('click',()=>monoPZ.reset());
projPZ=new PanZoomSvg($('projSvg'),renderProjection);monoPZ=new PanZoomSvg($('monoSvg'),renderMonomial);camera=new Camera3D($('rawCanvas'));
$('meta').textContent='Select a group in the navigator above to generate its A-sets in the browser.';
window.addEventListener('message',event=>{
 const message=event.data;
 if(!message||message.type!=='knockout-asets-viewer-data')return;
 DATA=message.data;
 if(!DATA)return;
 setGroupInputs(DATA.stored_group||DATA.requested_group);
 showMeta();
 renderAll();
});
window.parent?.postMessage({type:'knockout-asets-viewer-ready'},'*');

// Repaint in place so changing the page theme keeps the current A-set and camera.
new MutationObserver(() => {
  if (!DATA) return;
  renderProjection();
  camera?.render();
  renderMonomial();
}).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
