(()=>{
 let sequence=0;
 function enhance(){
  for(const input of document.querySelectorAll('input[type=password]:not([data-visibility-ready])')){
   input.dataset.visibilityReady='1';if(!input.id)input.id='password-visibility-'+(++sequence);
   const wrapper=document.createElement('span');wrapper.className='password-field';input.before(wrapper);wrapper.append(input);
   const button=document.createElement('button');button.type='button';button.className='password-visibility';button.setAttribute('aria-controls',input.id);button.setAttribute('aria-pressed','false');
   const label=()=>{const shown=input.type==='text';button.textContent=window.CandyI18n?.locale==='en'?(shown?'Hide':'Show'):(shown?'隐藏':'显示');button.setAttribute('aria-label',window.CandyI18n?.locale==='en'?(shown?'Hide password':'Show password'):(shown?'隐藏密码':'显示密码'))};
   label();button.addEventListener('click',()=>{const start=input.selectionStart,end=input.selectionEnd;input.type=input.type==='password'?'text':'password';button.setAttribute('aria-pressed',String(input.type==='text'));label();input.focus({preventScroll:true});if(start!==null)input.setSelectionRange(start,end)});wrapper.append(button);
  }
 }
 new MutationObserver(enhance).observe(document.body,{childList:true,subtree:true});enhance();
})();
