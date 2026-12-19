const API_URL="https://pmbzwbbofczahnckgjcq.supabase.co";
const PUBLIC_KEY="sb_publishable_N-BCEx_6Rqozppa8rrhKJQ_2dJMcKuu";
const $=selector=>document.querySelector(selector);
let currentPaymentMethod=null,currentInstallmentCount=0;
const digits=value=>String(value||"").replace(/\D/g,"");

function validCpf(raw){
 const cpf=digits(raw);
 if(cpf.length!==11||/^(\d)\1{10}$/.test(cpf))return false;
 const calc=(base,factor)=>{
  let sum=0;
  for(const digit of base)sum+=Number(digit)*factor--;
  const rest=(sum*10)%11;
  return rest===10?0:rest;
 };
 return calc(cpf.slice(0,9),10)===Number(cpf[9])&&calc(cpf.slice(0,10),11)===Number(cpf[10]);
}
function currency(cents){
 return new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format((Number(cents)||0)/100);
}
function date(value){
 if(!value)return "—";
 const raw=String(value);
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw)){
  const [year,month,day]=raw.split("-").map(Number);
  return new Date(year,month-1,day).toLocaleDateString("pt-BR");
 }
 return new Date(raw).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});
}
function methodName(value){
 return ({pix:"Cartão ou Pix (online)",cartao:"Cartão",especie:"Espécie",carne:"Carnê"})[value]||"Pagamento";
}
const CARNET_LIMITS=["2026-12-31","2027-01-10","2027-02-02"];
function today(){return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
function availableCarnetSlots(){return CARNET_LIMITS.filter(due=>due>=today());}
function recommendedDate(due){const [y,m,d]=due.split("-").map(Number);const dateValue=new Date(Date.UTC(y,m-1,d-3));while(dateValue.getUTCDay()===0||dateValue.getUTCDay()===6)dateValue.setUTCDate(dateValue.getUTCDate()-1);const suggested=dateValue.toISOString().slice(0,10);return suggested<today()?today():suggested;}
function moneyDate(value){return date(value);}
let currentCarnetDueDates=[];
function statusName(status){
 return ({paga:"Paga",pago:"Pago",pendente:"Pendente",aguardando:"Aguardando pagamento",cancelada:"Cancelada",cancelado:"Cancelado",estornado:"Estornado",falhou:"Não confirmado",parcial:"Pagamento parcial"})[status]||"Pendente";
}
function showMessage(message,isError=true){
 const node=$("#lookup-message");
 node.textContent=message;
 node.hidden=!message;
 node.classList.toggle("lookup-error",isError);
}
function addCell(row,value,className){
 const cell=document.createElement("td");
 cell.textContent=value??"—";
 if(className)cell.className=className;
 row.appendChild(cell);
 return cell;
}
function renderResult(data){
 const inscription=data.inscricao;
 const summary=data.resumo||{total:0,pagas:0,pendentes:0};
 const isCarnet=inscription.metodo_pagamento==="carne";
 currentPaymentMethod=inscription.metodo_pagamento;
 currentInstallmentCount=Number(inscription.parcelas||0);
 const firstName=String(inscription.nome_completo||"participante").trim().split(/\s+/)[0];
 $("#participant-first-name").textContent=firstName;
 $("#participant-name").textContent=inscription.nome_completo||"—";
 $("#registration-code").textContent=inscription.codigo_ingresso||"—";
 $("#registration-method").textContent=methodName(inscription.metodo_pagamento);
 $("#registration-total").textContent=currency(inscription.valor_total_centavos);
 $("#registration-date").textContent=date(inscription.created_at);
 const totalAmount=Number(inscription.valor_total_centavos||0);
 const remainingAmount=Number(data.saldo_devedor_centavos??data.pagamento?.remaining_centavos??summary.saldo_devedor_centavos??0);
 const paidAmount=Math.max(0,totalAmount-remainingAmount);
 $("#paid-count").textContent=currency(paidAmount);
 $("#pending-count").textContent=currency(remainingAmount);
 $("#total-count").textContent=currency(totalAmount);
 $("#paid-label").textContent="Valor já pago";
 $("#pending-label").textContent="Saldo em aberto";
 $("#total-label").textContent="Valor da inscrição";
 $("#installments-title").textContent=isCarnet?"Histórico de parcelas e pagamentos":"Situação do pagamento";

 const allPaid=remainingAmount<=0;
 const overall=$("#overall-status");
 overall.textContent=(allPaid?"PAGAMENTO QUITADO":"PAGAMENTO EM ABERTO")+(Number(data.devolucao_pendente_centavos||inscription.devolucao_pendente_centavos||0)>0?" · DEVOLUÇÃO PENDENTE: "+currency(Number(data.devolucao_pendente_centavos||inscription.devolucao_pendente_centavos)):"");
 overall.classList.toggle("is-paid",allPaid);

 const body=$("#installments-body");
 body.replaceChildren();
 if(isCarnet){
  const previousPaid=Number(data.pagamento_extra_centavos||0);
  if(previousPaid>0){
   const row=document.createElement("tr");
   addCell(row,"Pagamento anterior");
   addCell(row,"—");
   addCell(row,currency(previousPaid));
   const statusCell=addCell(row,"");
   const badge=document.createElement("span");
   badge.className="lookup-payment-status is-paid";
   badge.textContent="Pago";
   statusCell.appendChild(badge);
   addCell(row,date(data.pagamento_extra_paid_at));
   body.appendChild(row);
  }
  (data.parcelas||[]).forEach(part=>{
   const row=document.createElement("tr");
   addCell(row,part.numero+"ª parcela"+(part.status==="cancelada"?" (modalidade anterior)":""));
   addCell(row,date(part.vencimento));
   const paidPart=Number(part.valor_pago_centavos||0),balance=Number(part.saldo_centavos??part.valor_centavos??0);
   addCell(row,currency(part.valor_centavos)+(paidPart>0?" · "+currency(paidPart)+" pagos":"")+(Number(part.credito_aplicado_centavos||0)>0?" · "+currency(part.credito_aplicado_centavos)+" de crédito aplicado":"")+(balance>0?" · "+currency(balance)+" restantes":""));
   const statusCell=addCell(row,"");
   const badge=document.createElement("span");
   badge.className="lookup-payment-status"+(balance<=0?" is-paid":"");
   badge.textContent=part.status==="cancelada"?"Cancelada":balance<=0?"Paga":paidPart>0?"Pagamento parcial":"Pendente";
   statusCell.appendChild(badge);
   addCell(row,part.recomendacao_pagamento?date(part.recomendacao_pagamento):"—");
   const history=(part.historico_pagamentos||[]).map(item=>currency(item.valor_centavos)+" em "+date(item.data_pagamento)).join(" · ");
   addCell(row,history||date(part.pago_at));
   body.appendChild(row);
  });
 }else{
  const payment=data.pagamento||{};
  const row=document.createElement("tr");
  addCell(row,data.pagamento?.status==="parcial"?"Saldo pendente":"Pagamento único");
  addCell(row,"—");
  addCell(row,currency(data.pagamento?.status==="parcial"?data.pagamento.remaining_centavos:inscription.valor_total_centavos));
  const statusCell=addCell(row,"");
  const badge=document.createElement("span");
  badge.className="lookup-payment-status"+(payment.status==="pago"?" is-paid":"");
  badge.textContent=statusName(payment.status);
  statusCell.appendChild(badge);
  addCell(row,date(payment.paid_at));
  body.appendChild(row);
 }
 $("#lookup-results").hidden=false;
 const latestReceipt=(data.comprovantes||[]).find(item=>Array.isArray(item.installment_ids)&&item.installment_ids.length);
 const receiptButton=$("#download-installment-receipt");receiptButton.hidden=!latestReceipt;receiptButton.onclick=()=>downloadInstallmentReceipt(data,latestReceipt);
 renderOnlinePayment(data);
 renderPaymentMethodChange(data);
}

function renderPaymentMethodChange(data){
 const box=$("#method-change"),inscription=data.inscricao;
 const remaining=Number(data.saldo_devedor_centavos??data.pagamento?.remaining_centavos??0);
 box.hidden=remaining<=0||inscription.status==="cancelado"||inscription.status==="estornado";
 $("#method-change-options").hidden=true;
 $("#method-change-message").hidden=true;
 document.querySelectorAll("[data-method]").forEach(button=>{
  button.hidden=button.dataset.method===inscription.metodo_pagamento && button.dataset.method!=="carne";
 });
}
async function changePaymentMethod(method,button,dueDates=[]){
 const cpf=digits($("#lookup-cpf").value);
 if(cpf.length!==11){showMethodChangeMessage("Consulte novamente sua inscrição antes de alterar a modalidade.",true);return false;}
 const buttons=[...document.querySelectorAll("[data-method]")];
 buttons.forEach(item=>item.disabled=true);
 button.classList.add("is-loading");
 showMethodChangeMessage("Atualizando sua modalidade e recalculando o saldo. Aguarde.");
 try{
  const changed=await apiCall({action:"change_payment_method",cpf,method,...(method==="carne"?{due_dates:dueDates}:{})});
  if(method==="pix"||method==="cartao"){
   sessionStorage.setItem("acamp_online_payment_cpf",cpf);
   try{
    const checkout=await apiCall({action:"create_online_payment",cpf,payment_option:"full",preferred_method:method});
    if(!checkout.checkout_url)throw new Error("A InfinitePay não retornou o link de pagamento.");
    location.assign(checkout.checkout_url);
    return;
   }catch(checkoutError){
    await performLookup(cpf);
    showMethodChangeMessage("Sua modalidade foi alterada para "+(method==="pix"?"Pix":"cartão")+", mas não foi possível abrir o checkout agora. Use o botão de pagamento online para tentar novamente. "+(checkoutError.message||""),true);
    return;
   }
  }
  await performLookup(cpf);
  if(method==="carne"){
   const count=Number(changed.installments_count||0);
   showMethodChangeMessage("Pronto! Sua inscrição agora está no carnê. O saldo restante foi dividido em "+count+" parcela(s), preservando tudo o que você já pagou.");
  }else{
   showMethodChangeMessage("Pronto! Sua inscrição agora está em espécie. Os pagamentos anteriores foram preservados e o saldo restante será pago presencialmente à equipe.");
  }
  return true;
 }catch(error){
  await performLookup(cpf).catch(()=>{});
  showMethodChangeMessage(error.message||"Não foi possível alterar a modalidade. Tente novamente.",true);
  return false;
 }finally{
  document.querySelectorAll("[data-method]").forEach(item=>item.disabled=false);
  button.classList.remove("is-loading");
 }
}
function showMethodChangeMessage(message,isError=false){
 const node=$("#method-change-message");node.textContent=message;node.hidden=!message;node.classList.toggle("is-error",isError);
}
function downloadInstallmentReceipt(data,payment){const JsPDF=window.jspdf?.jsPDF;if(!JsPDF)throw new Error("Não foi possível carregar o gerador de PDF.");const part=(data.parcelas||[]).find(item=>payment.installment_ids.includes(item.id)&&item.status==="paga");if(!part)throw new Error("Não encontramos a parcela confirmada para gerar o comprovante.");const doc=new JsPDF({unit:"mm",format:"a4"});doc.setFillColor(25,28,25);doc.rect(0,0,210,48,"F");doc.setTextColor(255,255,255);doc.setFont("helvetica","bold");doc.setFontSize(10);doc.text("LEGACY / ACAMP 2027",18,17);doc.setFontSize(22);doc.text("COMPROVANTE DE PAGAMENTO",18,32);doc.setTextColor(35,38,34);doc.setFontSize(15);doc.text("PAGAMENTO CONFIRMADO",18,66);const rows=[["Participante",data.inscricao.nome_completo],["Código da inscrição",data.inscricao.codigo_ingresso],["Parcela",part.numero+"ª parcela"],["Vencimento",date(part.vencimento)],["Valor pago",currency(payment.valor_centavos)],["Data da confirmação",date(payment.paid_at)],["Pedido InfinitePay",payment.order_nsu||"—"],["Transação",payment.transaction_nsu||"—"],["Situação","PAGA"]];let y=88;doc.setFontSize(10);rows.forEach(([key,value])=>{doc.setFont("helvetica","bold");doc.text(key+":",18,y);doc.setFont("helvetica","normal");doc.text(String(value??"—"),75,y);y+=12;});doc.setFontSize(9);doc.setTextColor(95,95,95);doc.text("Comprovante gerado pelo sistema de inscrições LEGACY / ACAMP 2027.",18,215);doc.save("comprovante-acamp27-parcela-"+part.numero+".pdf");}
function showOnlinePaymentMessage(message,isError=false){
 const node=$("#online-payment-message");node.textContent=message;node.hidden=!message;node.classList.toggle("is-error",isError);
}
function renderOnlinePayment(data){
 const box=$("#online-payment"),inscription=data.inscricao,summary=data.resumo||{};
 const remaining=Number(data.saldo_devedor_centavos??data.pagamento?.remaining_centavos??0);
 const pending=Number(summary.pendentes||0);
 if(remaining<=0||inscription.metodo_pagamento==="especie"){box.hidden=true;return;}
 box.hidden=false;$("#online-pay-options").hidden=true;showOnlinePaymentMessage("");
 const options=[];
 if(inscription.metodo_pagamento==="carne"){
  const parts=(data.parcelas||[]).filter(p=>p.status==="pendente"&&Number(p.saldo_centavos??p.valor_centavos)>0);
  const balance=part=>Math.max(0,Number(part.saldo_centavos??part.valor_centavos??0));
  const one=parts.slice(0,1).reduce((sum,p)=>sum+balance(p),0);
  const full=parts.reduce((sum,p)=>sum+balance(p),0);
  if(parts.length===1)options.push({option:"one",label:"Pagar última parcela",amount:one});
  else{
   options.push({option:"one",label:"Pagar uma parcela",amount:one});
   if(parts.length>=3)options.push({option:"two",label:"Pagar duas parcelas",amount:parts.slice(0,2).reduce((sum,p)=>sum+balance(p),0)});
   options.push({option:"full",label:"Pagar integralmente",amount:full});
  }
 }else{
  options.push({option:"full",label:"Pagar integralmente",amount:Number(data.pagamento?.remaining_centavos??inscription.valor_total_centavos??0)});
 }
 $("#payment-options").innerHTML=options.map(o=>'<button type="button" class="payment-option-button" data-pay-option="'+o.option+'"><span>'+o.label+'</span><strong>'+currency(o.amount)+'</strong></button>').join("");
}
async function startOnlinePayment(option,button){
 const cpf=digits($("#lookup-cpf").value);
 if(cpf.length!==11){showOnlinePaymentMessage("Consulte novamente sua inscrição antes de iniciar o pagamento.",true);return;}
 const buttons=[...document.querySelectorAll("[data-pay-option]")];
 buttons.forEach(b=>b.disabled=true);button.textContent="Preparando pagamento...";
 showOnlinePaymentMessage("Estamos gerando seu checkout seguro na InfinitePay. Aguarde.");
 try{
  sessionStorage.setItem("acamp_online_payment_cpf",cpf);
  const request={action:"create_online_payment",cpf,payment_option:option};
  if(currentPaymentMethod==="pix"||currentPaymentMethod==="cartao")request.preferred_method=currentPaymentMethod;
  const result=await apiCall(request);
  if(!result.checkout_url)throw new Error("A InfinitePay não retornou o link de pagamento.");
  location.assign(result.checkout_url);
 }catch(error){
  showOnlinePaymentMessage(error.message||"Não foi possível preparar o pagamento. Tente novamente.",true);
  buttons.forEach(b=>b.disabled=false);
  button.innerHTML=button.dataset.originalLabel||button.textContent;
 }
}

function openCarnetSchedule(button){
 const slots=availableCarnetSlots(),select=$("#carnet-schedule-count");
 select.innerHTML='<option value="">Selecione</option>'+Array.from({length:slots.length},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' '+(i===0?'parcela':'parcelas')+'</option>').join("");
 select.value=String(Math.max(1,Math.min(slots.length,currentPaymentMethod==="carne"&&currentInstallmentCount?currentInstallmentCount:slots.length)));
 currentCarnetDueDates=[];
 for(let i=1;i<=3;i++){
  const label=$("#schedule-field-"+i),input=$("#schedule-date-"+i),slot=slots[i-1];
  label.hidden=!slot;input.required=Boolean(slot);
  if(!slot){input.value="";continue;}
  input.min=today();input.max=slot;
  input.value=recommendedDate(slot);
 }
 updateCarnetScheduleFields();
 $("#carnet-schedule-dialog").showModal();
}
function updateCarnetScheduleFields(){
 const slots=availableCarnetSlots(),count=Number($("#carnet-schedule-count").value||0);
 for(let i=1;i<=3;i++){
  const wrapper=$("#schedule-field-"+i),input=$("#schedule-date-"+i),visible=i<=count&&Boolean(slots[i-1]);
  wrapper.hidden=!visible;input.required=visible;
  if(!visible)continue;
  const prev=i>1?$("#schedule-date-"+(i-1)).value:"";
  input.min=prev?new Date(new Date(prev+"T00:00:00Z").getTime()+86400000).toISOString().slice(0,10):today();
  input.max=slots[i-1];
  if(!input.value||input.value<input.min||input.value>input.max)input.value=Math.max(Date.parse(recommendedDate(slots[i-1])+"T00:00:00Z"),Date.parse(input.min+"T00:00:00Z"))===Date.parse(recommendedDate(slots[i-1])+"T00:00:00Z")?recommendedDate(slots[i-1]):input.min;
 }
 $("#carnet-schedule-help").textContent=slots.length<3?"Datas disponíveis a partir de hoje: "+slots.map(date).join(", ")+". A recomendação é 3 dias antes; se cair no fim de semana, antecipamos para sexta-feira.":"Limites: 24/12/2026, 20/01/2027 e 02/02/2027. Recomendamos pagar 3 dias antes; quando cair no fim de semana, a sugestão passa para sexta-feira.";
}
$("#carnet-schedule-count").addEventListener("change",updateCarnetScheduleFields);
for(let i=1;i<=3;i++)$("#schedule-date-"+i).addEventListener("change",()=>{for(let later=i+1;later<=3;later++)$("#schedule-date-"+later).value="";updateCarnetScheduleFields();});
$("#carnet-schedule-cancel").addEventListener("click",()=>$("#carnet-schedule-dialog").close());
$("#carnet-schedule-form").addEventListener("submit",async event=>{
 event.preventDefault();
 const count=Number($("#carnet-schedule-count").value||0),slots=availableCarnetSlots(),dates=[];
 if(!count||count>slots.length){showMethodChangeMessage("Escolha uma quantidade de parcelas disponível.",true);return;}
 let prev="";
 for(let i=1;i<=count;i++){const value=$("#schedule-date-"+i).value;if(!value||value<today()||value>slots[i-1]||(prev&&value<=prev)){showMethodChangeMessage("Confira as datas e os vencimentos-limite.",true);return;}dates.push(value);prev=value;}
 const button=$("#carnet-schedule-save");button.disabled=true;button.textContent="Salvando...";
 try{
  const saved=await changePaymentMethod("carne",button,dates);
  if(saved)$("#carnet-schedule-dialog").close();
 }finally{button.disabled=false;button.textContent="Salvar datas ↗";}
});
async function apiCall(body){
 const response=await fetch(API_URL+"/functions/v1/acamp-api",{method:"POST",headers:{"Content-Type":"application/json",apikey:PUBLIC_KEY,Authorization:"Bearer "+PUBLIC_KEY},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||data.error)throw new Error(data.error||"Não foi possível realizar a solicitação.");
 return data;
}
async function callLookup(cpf){return await apiCall({action:"lookup_registration",cpf});}

$("#lookup-cpf").addEventListener("input",event=>{
 let value=digits(event.target.value).slice(0,11);
 value=value.replace(/(\d{3})(\d)/,"$1.$2")
  .replace(/(\d{3})(\d)/,"$1.$2")
  .replace(/(\d{3})(\d{1,2})$/,"$1-$2");
 event.target.value=value;
});
async function performLookup(cpf,autoReceipt=false){
 $("#lookup-results").hidden=true;$("#online-payment").hidden=true;showMessage("");
 if(!validCpf(cpf)){showMessage("Confira o CPF informado e tente novamente.");return;}
 const button=$("#lookup-submit");button.disabled=true;button.innerHTML="CONSULTANDO...";
 try{
  const result=await callLookup(cpf);
  if(!result.found){showMessage("Não encontramos uma inscrição vinculada a esse CPF. Confira os números digitados ou entre em contato com a equipe do Acamp.");return;}
  renderResult(result);
  if(autoReceipt){const receipt=(result.comprovantes||[]).find(item=>Array.isArray(item.installment_ids)&&item.installment_ids.some(id=>(result.parcelas||[]).some(part=>part.id===id&&part.status==="paga")));if(receipt){try{downloadInstallmentReceipt(result,receipt);}catch(err){showMessage("Pagamento confirmado. Use o botão para baixar o comprovante: "+(err.message||""),false);}}}
 }catch(error){showMessage(error.message||"Não foi possível consultar sua inscrição. Tente novamente.");}
 finally{button.disabled=false;button.innerHTML='Consultar inscrição <span>↗</span>';}
}
$("#lookup-form").addEventListener("submit",async event=>{event.preventDefault();await performLookup(digits($("#lookup-cpf").value));});
$("#online-pay-toggle").addEventListener("click",()=>{$("#online-pay-options").hidden=!$("#online-pay-options").hidden;});
$("#method-change-toggle").addEventListener("click",()=>{$("#method-change-options").hidden=!$("#method-change-options").hidden;});
$("#method-change-options").addEventListener("click",event=>{
 const button=event.target.closest("[data-method]");if(!button)return;
 if(button.dataset.method==="carne")openCarnetSchedule(button);
 else changePaymentMethod(button.dataset.method,button);
});
$("#payment-options").addEventListener("click",event=>{
 const button=event.target.closest("[data-pay-option]");if(!button)return;
 button.dataset.originalLabel=button.innerHTML;startOnlinePayment(button.dataset.payOption,button);
});
async function paymentReturn(){
 const query=new URLSearchParams(location.search);if(query.get("payment_return")!=="1")return;
 const order=query.get("order_nsu"),transaction=query.get("transaction_nsu"),slug=query.get("slug");
 const cpf=sessionStorage.getItem("acamp_online_payment_cpf")||"";
 let returnMessage="",returnError=false,result=null;
 try{
  if(!order||!transaction||!slug)throw new Error("Não recebemos todos os dados de retorno da InfinitePay. Consulte sua inscrição novamente.");
  result=await apiCall({action:"confirm_payment",order_nsu:order,transaction_nsu:transaction,slug,receipt_url:query.get("receipt_url")||null});
  returnMessage=result.paid?"Pagamento confirmado pela InfinitePay. Sua inscrição foi atualizada.":"O pagamento ainda não foi confirmado pela operadora. Consulte novamente em instantes.";
 }catch(error){returnMessage=error.message||"Não foi possível confirmar o pagamento.";returnError=true;}
 finally{
  history.replaceState({},"",location.pathname);
  sessionStorage.removeItem("acamp_online_payment_cpf");
  if(cpf){$("#lookup-cpf").value=cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,"$1.$2.$3-$4");await performLookup(cpf,Boolean(result?.paid));}
  showMessage(returnMessage,returnError);
 }
}
paymentReturn();