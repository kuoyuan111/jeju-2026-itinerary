// Manual light/dark theme toggle
const themeKey=(bucket??"")+'macao-2027-theme-v1', themeBtn=id('themeBtn'), themeMeta=$('meta[name="theme-color"]');
const darkQuery=matchMedia('(prefers-color-scheme:dark)');
let themePref=null;
try{const t=localStorage.getItem(themeKey);if(t==='dark'||t==='light')themePref=t;}catch(e){}
function applyTheme(){
 if(themePref)doc.documentElement.dataset.theme=themePref;
 else doc.documentElement.removeAttribute('data-theme');
 const isDark=themePref==='dark'||(!themePref&&darkQuery.matches);
 themeBtn.setAttribute('aria-pressed',String(isDark));
 themeBtn.setAttribute('aria-label',isDark?'切換淺色模式':'切換深色模式');
 themeBtn.querySelector('use').setAttribute('href',isDark?'#i-sun':'#i-moon');
 themeBtn.querySelector('span').textContent=isDark?'淺色':'深色';
 if(themeMeta)themeMeta.content=isDark?'#0b1e24':'#113e47';
}
themeBtn.onclick=()=>{
 const isDark=themePref==='dark'||(!themePref&&darkQuery.matches);
 themePref=isDark?'light':'dark';
 try{localStorage.setItem(themeKey,themePref)}catch(e){}
 applyTheme();
};
darkQuery.addEventListener?.('change',()=>{if(!themePref)applyTheme()});
applyTheme();

// Copy text helper (hotel inquiry + backup codes)
async function copyText(text,okMsg){
 try{
  if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);notify(okMsg);return true}
 }catch(e){}
 const ta=doc.createElement('textarea');
 ta.value=text;ta.style.position='fixed';ta.style.opacity='0';doc.body.append(ta);
 ta.select();let ok=false;try{ok=doc.execCommand('copy')}catch(e){}
 ta.remove();
 notify(ok?okMsg:'請手動長按文字複製。');
 return ok;
}
for(const btn of all('[data-copy]')){
 btn.onclick=()=>{
  const el=id(btn.dataset.copy);
  if(el)copyText(el.textContent.trim(),btn.dataset.copy==='hotel-en'?'已複製英文詢問範本。':'已複製中文詢問範本。');
 };
}
