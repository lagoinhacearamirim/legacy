const URL_API="https://pmbzwbbofczahnckgjcq.supabase.co";
const PUBLIC_KEY="sb_publishable_N-BCEx_6Rqozppa8rrhKJQ_2dJMcKuu";
const form=document.querySelector("#registration-form");
const steps=[...document.querySelectorAll(".wizard-step")];
const $=s=>document.querySelector(s);
let step=1;
let lastCarnet=null;
const val=n=>form.elements[n]?.value??"";
const chosen=n=>form.querySelector('[name="'+n+'"]:checked')?.value??"";
const digits=s=>String(s||"").replace(/\D/g,"");
const text=s=>String(s||"").trim();
function error(message){$("#form-error").textContent=message||"";$("#form-error").hidden=!message;}
let currentActivity="finalizar a inscrição no ACAMP";
let submissionInProgress=false;
let loaderTimer=null;
function beginLoading(title,message){
 clearTimeout(loaderTimer);
 loaderTimer=window.setTimeout(()=>{
  const overlay=$("#registration-loader");
  if(!overlay)return;
  $("#registration-loader-title").textContent=title;
  $("#registration-loader-message").textContent=message;
  overlay.hidden=false;
  overlay.setAttribute("aria-hidden","false");
 },1000);
}
function endLoading(){
 clearTimeout(loaderTimer);
 loaderTimer=null;
 const overlay=$("#registration-loader");
 if(overlay){overlay.hidden=true;overlay.setAttribute("aria-hidden","true");}
}
async function waitForServer(task,title="Processando sua solicitação",message="Estamos aguardando a confirmação do servidor. Não feche esta página."){
 beginLoading(title,message);
 try{return await task();}
 finally{endLoading();}
}
function reportSupportError(code,activity=currentActivity){
 const validCode=/^AC-\d{3}$/.test(String(code))?String(code):"AC-999";
 const message="Olá, estava tentando "+activity+" e apareceu o erro "+validCode;
 $("#form-error").textContent="Erro "+validCode+". Contate o suporte.";
 $("#form-error").hidden=false;
 const whatsapp="https://wa.me/5584991000682?text="+encodeURIComponent(message);
 window.setTimeout(()=>{window.location.href=whatsapp;},700);
}
function isSupportError(err){return Boolean(err&&err.errorCode);}
function validCpf(raw){const c=digits(raw);if(c.length!==11||/^(\d)\1{10}$/.test(c))return false;const calc=(base,f)=>{let sum=0;for(const n of base)sum+=Number(n)*f--;const r=(sum*10)%11;return r===10?0:r;};return calc(c.slice(0,9),10)===Number(c[9])&&calc(c.slice(0,10),11)===Number(c[10]);}
function showStep(n){step=n;steps.forEach(p=>p.hidden=Number(p.dataset.step)!==n);$("#back-button").hidden=n===1;$("#next-button").hidden=n===4;$("#submit-button").hidden=n!==4;$("#progress-bar").style.width=(n*25)+"%";$("#progress-label").textContent="ETAPA 0"+n+" DE 04";error("");$("#registration-panel").scrollIntoView({behavior:"smooth",block:"start"});}
function showIf(id,yes){$(id).hidden=!yes;}
function updateGreeting(){const first=text(val("nome_completo")).split(/\s+/)[0]||"você";$("#greeting-name").textContent="Olá, "+first+"!";$("#greeting-ready").textContent=chosen("genero")==="F"?"Pronta":chosen("genero")==="M"?"Pronto":"Pronto(a)";}
function updateReligious(){const ev=chosen("evangelico");showIf("#evangelical-fields",ev==="sim");showIf("#religion-fields",ev==="nao");const church=chosen("igreja_tipo");showIf("#lagoinha-fields",ev==="sim"&&church==="lagoinha");showIf("#other-church-field",ev==="sim"&&church==="outra_igreja");showIf("#other-lagoinha-field",ev==="sim"&&church==="lagoinha"&&chosen("igreja_unidade")==="outra_lagoinha");showIf("#religion-other-field",ev==="nao"&&chosen("religiao")==="outra");}
const CARNET_LIMITS=[{date:"2026-12-31",label:"31/12/2026"},{date:"2027-01-10",label:"10/01/2027"},{date:"2027-02-02",label:"02/02/2027"}];
function availableCarnetSlots(){const current=today();return CARNET_LIMITS.filter(slot=>slot.date>=current);}
function recommendation(due){const [y,m,d]=due.split("-").map(Number);const day=new Date(Date.UTC(y,m-1,d-3));while(day.getUTCDay()===0||day.getUTCDay()===6)day.setUTCDate(day.getUTCDate()-1);const value=day.toISOString().slice(0,10);return value<today()?today():value;}
function updateCarnetDateFields(){
 const slots=availableCarnetSlots(),select=$("#installment-count"),previous=Number(select.value||0),max=Math.min(3,slots.length);
 const selected=previous>0&&previous<=max?previous:0;
 select.innerHTML='<option value="">Selecione</option>'+Array.from({length:max},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' '+((i+1)===1?'parcela':'parcelas')+'</option>').join("");
 select.value=selected?String(selected):"";
 for(let i=1;i<=3;i++){
  const field=$("#carnet-date-field-"+i),input=$("#installment-date-"+i),label=$("#installment-date-label-"+i),help=$("#installment-date-help-"+i),slot=slots[i-1],visible=Boolean(slot&&selected>=i);
  field.hidden=!visible;input.required=visible;
  if(!slot){input.value="";input.required=false;continue;}
  const previousDate=i>1?$("#installment-date-"+(i-1)).value:"";
  input.min=previousDate?new Date(new Date(previousDate+"T00:00:00Z").getTime()+86400000).toISOString().slice(0,10):today();
  input.max=slot.date;
  label.textContent="Data da "+i+"ª parcela (limite: "+slot.label+")";
  const suggested=recommendation(slot.date);
  if(visible&&(!input.value||input.value< input.min||input.value>input.max))input.value=suggested<input.min?input.min:suggested;
  help.textContent="Sugestão para pagar: "+new Date(suggested+"T12:00:00").toLocaleDateString("pt-BR")+". Você pode escolher outra data antes do limite.";
 }
 $("#carnet-deadline-note").textContent=slots.length<3?"Como o primeiro prazo já passou, o carnê permite no máximo "+slots.length+" parcela(s), com os limites disponíveis a partir de hoje.":"Escolha as datas de pagamento. Limites: 31/12/2026, 10/01/2027 e 02/02/2027.";
}
function updatePayment(){const chosenMethod=chosen("metodo_pagamento"),carne=chosenMethod==="carne";showIf("#installment-options",carne);showIf("#checkout-method-note",chosenMethod==="pix");$("#installment-count").required=carne;if(carne)updateCarnetDateFields();else document.querySelectorAll("#carnet-date-fields input").forEach(input=>input.required=false);}
function required(n,msg){if(!text(val(n)))throw new Error(msg);}
function validate(n){
 if(n===1&&!chosen("genero"))throw new Error("Selecione uma opção de gênero.");
 if(n===2){required("nome_completo","Informe seu nome completo.");if(text(val("nome_completo")).length<3)throw new Error("Informe seu nome completo.");required("data_nascimento","Informe sua data de nascimento.");if(val("data_nascimento")>=today())throw new Error("A data de nascimento deve estar no passado.");if(!validCpf(val("cpf")))throw new Error("Confira o CPF informado.");if(digits(val("telefone")).length<10)throw new Error("Informe um telefone com DDD.");if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val("email").trim()))throw new Error("Informe um e-mail válido.");}
 if(n===3){const ev=chosen("evangelico");if(!ev)throw new Error("Responda se você é evangélico(a).");if(ev==="sim"){if(!chosen("igreja_tipo"))throw new Error("Informe se é da Lagoinha ou de outra igreja.");if(chosen("igreja_tipo")==="lagoinha"){if(!chosen("igreja_unidade"))throw new Error("Informe qual unidade da Lagoinha.");if(chosen("igreja_unidade")==="outra_lagoinha")required("igreja_nome_lagoinha","Informe qual Lagoinha você frequenta.");}if(chosen("igreja_tipo")==="outra_igreja")required("igreja_nome_outra","Informe o nome da sua igreja.");}else{if(!chosen("religiao"))throw new Error("Selecione sua religião.");if(chosen("religiao")==="outra")required("religiao_outra","Digite sua religião.");}}
 if(n===4){const m=chosen("metodo_pagamento");if(!m)throw new Error("Selecione uma forma de pagamento.");if(m==="carne"){
 const count=Number(val("parcelas")),slots=availableCarnetSlots();
 if(!Number.isInteger(count)||count<1||count>slots.length)throw new Error("Escolha uma quantidade de parcelas disponível para a data atual.");
 let previous="";
 for(let i=1;i<=count;i++){
  const value=val("installment-date-"+i),limit=slots[i-1]?.date;
  if(!value)throw new Error("Escolha a data da "+i+"ª parcela.");
  if(value<today()||value>limit||(previous&&value<=previous))throw new Error("Confira as datas: cada parcela deve respeitar seu limite e vir depois da anterior.");
  previous=value;
 }
}if(!form.elements.consentimento_privacidade.checked)throw new Error("Confirme a leitura da Política de Privacidade.");if(!form.elements.consentimento_dados_sensiveis.checked)throw new Error("Confirme a autorização para o tratamento da informação religiosa.");}
}
function today(){return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
function payload(){const ev=chosen("evangelico")==="sim";const church=chosen("igreja_tipo");const unit=chosen("igreja_unidade");return {action:"register",redirect_url:location.origin+location.pathname+"?payment_return=1",genero:chosen("genero"),nome_completo:text(val("nome_completo")),data_nascimento:val("data_nascimento"),cpf:digits(val("cpf")),telefone:digits(val("telefone")),email:val("email").trim().toLowerCase(),is_evangelico:ev,igreja_tipo:ev?church:null,igreja_unidade:ev&&church==="lagoinha"?unit:null,igreja_nome:ev?(church==="outra_igreja"?val("igreja_nome_outra"):unit==="outra_lagoinha"?val("igreja_nome_lagoinha"):null):null,religiao:ev?null:chosen("religiao"),religiao_outra:!ev&&chosen("religiao")==="outra"?val("religiao_outra"):null,metodo_pagamento:chosen("metodo_pagamento"),parcelas:chosen("metodo_pagamento")==="carne"?Number(val("parcelas")):1,due_dates:chosen("metodo_pagamento")==="carne"?Array.from({length:Number(val("parcelas"))},(_,i)=>val("installment-date-"+(i+1))):[],consentimento_privacidade:form.elements.consentimento_privacidade.checked,consentimento_dados_sensiveis:form.elements.consentimento_dados_sensiveis.checked};}
async function apiCall(body){
 let res,data;
 try{
  res=await fetch(URL_API+"/functions/v1/acamp-api",{method:"POST",headers:{"Content-Type":"application/json",apikey:PUBLIC_KEY,Authorization:"Bearer "+PUBLIC_KEY},body:JSON.stringify(body)});
  data=await res.json().catch(()=>null);
 }catch(err){
  const failure=new Error("Falha de comunicação com o servidor.");
  failure.errorCode="AC-901";
  throw failure;
 }
 if(!data){
  const failure=new Error("Resposta inválida do servidor.");
  failure.errorCode="AC-999";
  throw failure;
 }
 if(!res.ok||data.error){
  const failure=new Error(data.error||"Não foi possível concluir a solicitação.");
  if(data.error_code)failure.errorCode=data.error_code;
  else if(res.status>=500)failure.errorCode="AC-999";
  throw failure;
 }
 return data;
}
function currency(c){return new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(c/100);}
function months(date,n){const [y,m,d]=date.split("-").map(Number);const first=new Date(y,m-1+n,1);const last=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();return new Date(first.getFullYear(),first.getMonth(),Math.min(d,last)).toLocaleDateString("pt-BR");}
function makePdf(result,p){const JsPDF=window.jspdf?.jsPDF;if(!JsPDF)throw new Error("Não foi possível carregar o gerador de PDF.");const doc=new JsPDF({unit:"mm",format:"a4"});(result.parcelas||[]).forEach((part,i)=>{if(i)doc.addPage();doc.setFillColor(25,28,25);doc.rect(0,0,210,48,"F");doc.setTextColor(255,255,255);doc.setFont("helvetica","bold");doc.setFontSize(10);doc.text("LEGACY / ACAMP 2027",18,17);doc.setFontSize(23);doc.text("CARNÊ DE INSCRIÇÃO",18,32);doc.setTextColor(35,38,34);doc.setFontSize(16);doc.text("PARCELA "+part.numero+" DE "+result.parcelas.length,18,67);const rows=[["Participante",p.nome_completo],["CPF",p.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,"$1.$2.$3-$4")],["Telefone",p.telefone],["E-mail",p.email],["Código",result.inscription.codigo_ingresso],["Valor total",currency(result.inscription.valor_total_centavos)],["Valor da parcela",currency(part.valor_centavos)],["Vencimento",part.vencimento?new Date(part.vencimento+"T12:00:00").toLocaleDateString("pt-BR"):"—"],["Situação",part.status==="paga"?"PAGA":"PENDENTE"]];let y=86;doc.setFontSize(11);rows.forEach(([k,v])=>{doc.setFont("helvetica","bold");doc.text(k+":",18,y);doc.setFont("helvetica","normal");doc.text(String(v),76,y);y+=11;});doc.setDrawColor(180,180,180);doc.line(18,188,192,188);doc.setFontSize(9);doc.setTextColor(95,95,95);doc.text("A confirmação do pagamento deve ser realizada pela equipe organizadora.",18,198);doc.setFont("helvetica","bold");doc.setTextColor(170,42,43);doc.text("ACAMP 2027 · 06 A 08 DE FEVEREIRO",18,274);});const name=p.nome_completo.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/gi,"-").toLowerCase();doc.save("carne-acamp27-"+name+".pdf");}
function success(result,p){
 form.hidden=true;
 $(".wizard-progress").hidden=true;
 $("#wizard-success").hidden=false;
 $("#success-code-value").textContent=result.inscription.codigo_ingresso;
 if(result.method==="carne"){
  $("#success-message").textContent="Sua inscrição foi registrada! Escolha baixar seu carnê em PDF ou pagar a primeira parcela agora pela InfinitePay.";
  $("#download-pdf").hidden=false;
  $("#pay-first-installment").hidden=false;
  lastCarnet=()=>makePdf(result,p);
 }else{
  $("#success-message").textContent="Sua inscrição foi registrada. A situação do pagamento poderá ser consultada na página Minha inscrição.";
 }
}
$("#pay-first-installment").addEventListener("click",async()=>{
 const button=$("#pay-first-installment");button.disabled=true;button.textContent="PREPARANDO PAGAMENTO...";
 try{const cpf=digits(val("cpf"));sessionStorage.setItem("acamp_online_payment_cpf",cpf);const result=await waitForServer(()=>apiCall({action:"create_online_payment",cpf,payment_option:"one"}),"Gerando pagamento","Estamos preparando o checkout da primeira parcela.");if(!result.checkout_url)throw new Error("A InfinitePay não retornou o link de pagamento.");location.assign(result.checkout_url);}
 catch(err){error(err.message||"Não foi possível gerar o pagamento online.");button.disabled=false;button.textContent="Pagar primeira parcela agora ↗";}
});
$("#download-pdf").addEventListener("click",()=>{
 const feedback=$("#download-feedback");
 try{
  if(!lastCarnet)throw new Error("O carnê não está disponível nesta inscrição.");
  lastCarnet();
  feedback.textContent="Download do carnê iniciado.";
  feedback.hidden=false;
 }catch(err){
  feedback.textContent=err.message||"Não foi possível gerar o PDF. Tente novamente.";
  feedback.hidden=false;
 }
});
$("#nome-completo").addEventListener("input",updateGreeting);
form.addEventListener("change",event=>{updateReligious();if(event.target?.id?.startsWith("installment-date-")){const index=Number(event.target.id.split("-").pop());for(let i=index+1;i<=3;i++)$("#installment-date-"+i).value="";}updatePayment();});
$("#cpf").addEventListener("input",e=>{let v=digits(e.target.value).slice(0,11);v=v.replace(/(\d{3})(\d)/,"$1.$2").replace(/(\d{3})(\d)/,"$1.$2").replace(/(\d{3})(\d{1,2})$/,"$1-$2");e.target.value=v;});
$("#telefone").addEventListener("input",e=>{let v=digits(e.target.value).slice(0,11);v=v.replace(/^(\d{2})(\d)/,"($1) $2").replace(/(\d{5})(\d{1,4})$/,"$1-$2");e.target.value=v;});
$("#next-button").addEventListener("click",()=>{try{validate(step);if(step===1)updateGreeting();showStep(Math.min(4,step+1));}catch(e){error(e.message);}});
$("#back-button").addEventListener("click",()=>showStep(Math.max(1,step-1)));
form.addEventListener("submit",async e=>{
 e.preventDefault();
 if(submissionInProgress)return;
 try{validate(4);}catch(err){error(err.message);return;}
 submissionInProgress=true;
 error("");
 currentActivity="finalizar a inscrição no ACAMP";
 const submit=$("#submit-button"),next=$("#next-button"),back=$("#back-button");
 submit.disabled=true;next.disabled=true;back.disabled=true;
 submit.setAttribute("aria-busy","true");
 submit.textContent="REGISTRANDO...";
 try{
  const p=payload();
  const result=await waitForServer(()=>apiCall(p),"Registrando inscrição","Estamos salvando seus dados e aguardando o retorno do sistema.");
  if(result.checkout_url){currentActivity="gerar o checkout do pagamento da inscrição";location.assign(result.checkout_url);return;}
  success(result,p);
 }catch(err){
  if(err?.errorCode==="AC-103")error("Este CPF já possui uma inscrição no ACAMP 2027. Se você já se inscreveu, consulte sua inscrição. Se acredita que isso é um engano, entre em contato com a equipe.");
  else if(err?.errorCode==="AC-902")error("Muitas tentativas em pouco tempo. Aguarde alguns minutos antes de tentar novamente.");
  else if(isSupportError(err))reportSupportError(err.errorCode);
  else error(err.message||"Ocorreu um erro ao registrar sua inscrição.");
 }finally{
  submissionInProgress=false;
  submit.disabled=false;next.disabled=false;back.disabled=false;
  submit.removeAttribute("aria-busy");
  submit.innerHTML='Finalizar inscrição <span>↗</span>';
 }
});

async function paymentReturn(){const q=new URLSearchParams(location.search);if(q.get("payment_return")!=="1")return;currentActivity="confirmar o pagamento e retornar ao site";const order=q.get("order_nsu"),transaction=q.get("transaction_nsu"),slug=q.get("slug");const box=document.createElement("div");box.className="wizard-error";box.hidden=false;if(!order||!transaction||!slug){reportSupportError("AC-301","retornar do checkout para confirmar o pagamento");return;}try{const result=await waitForServer(()=>apiCall({action:"confirm_payment",order_nsu:order,transaction_nsu:transaction,slug,receipt_url:q.get("receipt_url")||null}),"Verificando pagamento","Estamos consultando a confirmação da InfinitePay. Aguarde sem atualizar a página.");box.textContent=result.paid?"Pagamento confirmado pela InfinitePay. Sua inscrição está quitada!":"Checkout retornou, mas a confirmação ainda não foi recebida. A situação será atualizada após a confirmação da InfinitePay.";}catch(err){if(isSupportError(err)){reportSupportError(err.errorCode);return;}box.textContent=err.message;}$("#registration-panel").prepend(box);history.replaceState({},"",location.pathname);}
endLoading();
paymentReturn();
