import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";
const API="https://pmbzwbbofczahnckgjcq.supabase.co",KEY="sb_publishable_N-BCEx_6Rqozppa8rrhKJQ_2dJMcKuu";
const sb=createClient(API,KEY),$=s=>document.querySelector(s);let rows=[],method="all",status="all",charts={},excludedPairs=new Set(),duplicateGroups=[],activeMergeGroup=null,activePaymentMethodRegistration=null,activeInstallmentPayment=null,activeInstallmentConfirmation=null;
function alertMsg(msg,login=false){const el=login?$("#login-error"):$("#admin-alert");el.textContent=msg||"";el.hidden=!msg;}
function money(c){return new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format((Number(c)||0)/100);}
function norm(s){return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g,"");}
function escape(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function group(m){return m==="especie"?"especie":m==="carne"?"carne":"digital";}
function today(){return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
const CARNET_LIMITS=["2026-12-31","2027-01-10","2027-02-02"];
function availableCarnetSlots(){return CARNET_LIMITS.filter(d=>d>=today());}
function recommendedPaymentDate(due){const [y,m,d]=due.split("-").map(Number);const v=new Date(Date.UTC(y,m-1,d-3));while(v.getUTCDay()===0||v.getUTCDay()===6)v.setUTCDate(v.getUTCDate()-1);const result=v.toISOString().slice(0,10);return result<today()?today():result;}
function installmentPaid(part){const entries=part.inscricao_parcela_pagamentos||[],logged=entries.reduce((sum,p)=>sum+Number(p.valor_centavos||0),0);return part.status==="paga"?Number(part.valor_centavos):Math.min(Number(part.valor_centavos),logged);}
function installmentCreditApplied(registration,part){let credit=Number(registration.credito_centavos||0);const ordered=(registration.inscricao_parcelas||[]).filter(p=>p.status!=="cancelada").slice().sort((a,b)=>a.numero-b.numero);for(const item of ordered){const balance=Math.max(0,Number(item.valor_centavos)-installmentPaid(item)),applied=Math.min(balance,credit);credit-=applied;if(item.id===part.id)return applied;}return 0;}
function summary(r){const payments=r.pagamentos||[],parts=r.inscricao_parcelas||[],paidByPayments=payments.filter(p=>p.status==="pago"&&!(p.provedor==="manual"&&p.metodo_pagamento==="carne")&&!(Array.isArray(p.payload_checkout?.installment_ids)&&p.payload_checkout.installment_ids.length>0)).reduce((sum,p)=>sum+Number(p.paid_amount_centavos??p.amount_confirmado_centavos??p.valor_centavos??0),0),paidByParts=parts.reduce((sum,p)=>sum+installmentPaid(p),0),paidAmount=Math.min(Number(r.valor_total_centavos||0),paidByPayments+paidByParts+Number(r.credito_centavos||0)),remainingAmount=Math.max(0,Number(r.valor_total_centavos||0)-paidAmount),paid=remainingAmount===0;if(r.metodo_pagamento==="carne"){const active=parts.filter(x=>x.status!=="cancelada"),pending=active.filter(x=>installmentPaid(x)<Number(x.valor_centavos)).length,paidCount=active.filter(x=>installmentPaid(x)>=Number(x.valor_centavos)).length;return{paid,pending,paidCount,total:active.length,paidAmount,remainingAmount,label:paid?"Quitado":paidAmount>0?money(paidAmount)+" pagos · "+money(remainingAmount)+" em aberto":pending+" parcela(s) pendente(s)"};}return{paid,pending:paid?0:1,paidCount:paid?1:0,total:1,paidAmount,remainingAmount,label:paid?"Quitado":paidAmount>0?"Pagamento parcial":"Pendente"};}
function filtered(){const q=norm($("#search-name").value);return rows.filter(r=>{if(q&&!norm(r.nome_completo).includes(q))return false;if(method!=="all"&&group(r.metodo_pagamento)!==method)return false;const s=summary(r);if(status==="paid"&&!s.paid)return false;if(status==="pending"&&s.paid)return false;if(status.startsWith("parts-")&&(r.metodo_pagamento!=="carne"||s.pending!==Number(status.split("-")[1])))return false;return true;});}
function methodName(m){return({pix:"Pix",cartao:"Cartão",especie:"Espécie",carne:"Carnê"})[m]||m;}
function date(s){return s?new Date(s+(s.length===10?"T00:00:00":"")).toLocaleDateString("pt-BR"):"—";}
function drawList(){
 if(method==="duplicates"){
  $("#registration-list").hidden=true;$("#duplicate-groups").hidden=false;
  duplicateGroups=findDuplicateGroups();
  $("#list-count").textContent=duplicateGroups.length+" grupo(s) de possíveis duplicatas";
  $("#empty-list").hidden=duplicateGroups.length>0;
  renderDuplicateGroups();
  return;
 }
 $("#registration-list").hidden=false;$("#duplicate-groups").hidden=true;
 const list=filtered();$("#list-count").textContent=list.length+" de "+rows.length+" inscrições";$("#empty-list").hidden=list.length>0;
 $("#registration-list").innerHTML=list.map(r=>{const s=summary(r),parts=r.inscricao_parcelas||[],payments=r.pagamentos||[];let details="";
 if(r.metodo_pagamento==="carne"){details=parts.slice().sort((a,b)=>a.numero-b.numero).map(p=>{
  const paid=installmentPaid(p),credit=installmentCreditApplied(r,p),balance=Math.max(0,Number(p.valor_centavos)-paid-credit),entries=(p.inscricao_parcela_pagamentos||[]);
  const recommendation=p.status==="pendente"&&balance>0?" · Sugestão: "+date(recommendedPaymentDate(p.vencimento)):"";
  const history=entries.map(item=>money(item.valor_centavos)+" em "+date(item.data_pagamento)).join(" · ")||(p.status==="paga"&&p.pago_at?"Confirmado em "+date(p.pago_at):"");
  const state=p.status==="cancelada"?"Cancelada":balance<=0?"Paga":paid>0?"Parcial":"Pendente";
  return '<div class="installment-row"><div class="installment-detail"><strong>'+p.numero+"ª parcela · "+state+'</strong><span>Limite: '+date(p.vencimento)+' · Valor: '+money(p.valor_centavos)+'</span><span>Pago: '+money(paid)+' · Crédito aplicado: '+money(credit)+' · Falta: '+money(balance)+recommendation+'</span>'+(history?'<small>Histórico: '+escape(history)+'</small>':'')+'</div>'+(balance>0&&p.status==="pendente"?'<button data-record-payment="'+p.id+'">Registrar pagamento</button>':"")+"</div>";
 }).join("");}
 else if(r.metodo_pagamento==="especie"&&!s.paid){const p=payments.find(x=>x.metodo_pagamento==="especie"&&x.status==="aguardando");if(p)details='<button class="cash-paid-button" data-cash="'+p.id+'">Marcar como recebido</button>';}
 const contact='<div class="participant-contact"><span>'+escape(r.telefone)+'</span><span>'+escape(r.email)+'</span></div>';
 return '<article class="registration-item"><div><div class="participant-name">'+escape(r.nome_completo)+'</div><span class="participant-code">'+escape(r.codigo_ingresso)+'</span></div>'+contact+'<div><div class="payment-method">'+methodName(r.metodo_pagamento)+'</div><div class="installment-summary">'+money(r.valor_total_centavos)+'</div><button class="change-method-button" data-change-method="'+r.id+'" '+(s.paid?'disabled':'')+'>Alterar forma</button></div><div><span class="payment-status '+(s.paid?"paid":"")+'">'+s.label+'</span>'+(r.metodo_pagamento==="carne"?'<div class="installment-summary">'+s.paidCount+" de "+s.total+" parcelas pagas</div>":"")+(Number(r.devolucao_pendente_centavos||0)>0?'<div class="installment-summary">Valor pendente devolver: '+money(r.devolucao_pendente_centavos)+'</div><button class="refund-returned-button" data-refund-returned="'+r.id+'">Marcar como devolvido</button>':Number(r.devolucao_realizada_centavos||0)>0?'<div class="installment-summary">Devolvido: '+money(r.devolucao_realizada_centavos)+'</div>':"")+'</div><div>'+(r.metodo_pagamento==="carne"?details:r.metodo_pagamento==="especie"?details:date(r.created_at))+'</div></article>';
 }).join("");
}
function normalized(value){return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");}
function normalizedPhone(value){let d=String(value||"").replace(/\D/g,"");if(d.startsWith("55")&&(d.length===12||d.length===13))d=d.slice(2);return d;}
function editSimilarity(a,b){
 if(a===b)return 1;if(!a||!b)return 0;
 const prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){let current=[i];for(let j=1;j<=b.length;j++)current[j]=Math.min(current[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev.splice(0,prev.length,...current);}
 return 1-prev[b.length]/Math.max(a.length,b.length);
}
function pairKey(a,b){return [a,b].sort().join(":");}
function duplicateReason(a,b){
 const cpfA=String(a.cpf||"").replace(/\D/g,""),cpfB=String(b.cpf||"").replace(/\D/g,"");
 if(cpfA.length===11&&cpfA===cpfB)return "Mesmo CPF";
 const phoneA=normalizedPhone(a.telefone),phoneB=normalizedPhone(b.telefone);
 if(phoneA.length>=10&&phoneA===phoneB)return "Mesmo telefone";
 const emailA=String(a.email||"").trim().toLowerCase(),emailB=String(b.email||"").trim().toLowerCase();
 if(emailA&&emailA===emailB)return "Mesmo e-mail";
 const nameA=normalized(a.nome_completo),nameB=normalized(b.nome_completo);
 if(nameA.length>=9&&nameB.length>=9&&editSimilarity(nameA,nameB)>=0.84)return "Nome muito semelhante";
 return "";
}
function findDuplicateGroups(){
 const parent=rows.map((_,i)=>i),edges=[];
 const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 const join=(a,b)=>{a=root(a);b=root(b);if(a!==b)parent[b]=a;};
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j],key=pairKey(a.id,b.id);if(excludedPairs.has(key))continue;
  const reason=duplicateReason(a,b);if(reason){edges.push({a:a.id,b:b.id,reason});join(i,j);}
 }
 const buckets=new Map();edges.forEach(edge=>{const index=root(rows.findIndex(r=>r.id===edge.a));if(!buckets.has(index))buckets.set(index,{records:[],edges:[]});buckets.get(index).edges.push(edge);});
 for(const group of buckets.values()){const ids=new Set(group.edges.flatMap(e=>[e.a,e.b]));group.records=rows.filter(r=>ids.has(r.id)).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));}
 return [...buckets.values()].filter(g=>g.records.length>1);
}
function renderDuplicateGroups(){
 $("#duplicate-groups").innerHTML=duplicateGroups.map((g,index)=>{
  const tags=[...new Set(g.edges.map(e=>e.reason))].map(reason=>'<span class="duplicate-reason">'+escape(reason)+'</span>').join("");
  const cards=g.records.map(r=>'<article class="duplicate-person"><div class="participant-name">'+escape(r.nome_completo)+'</div><span class="participant-code">'+escape(r.codigo_ingresso)+'</span><div class="duplicate-person-details"><span>CPF: '+escape(r.cpf||"—")+'</span><span>Telefone: '+escape(r.telefone||"—")+'</span><span>E-mail: '+escape(r.email||"—")+'</span><span>Pagamento: '+escape(methodName(r.metodo_pagamento))+' · '+money(r.valor_total_centavos)+'</span><span>Cadastro: '+date(r.created_at)+'</span></div></article>').join("");
  const actions=g.edges.map(e=>{const a=rows.find(r=>r.id===e.a),b=rows.find(r=>r.id===e.b);return '<div class="duplicate-pair-action"><span>'+escape(a?.nome_completo||"Cadastro")+' ↔ '+escape(b?.nome_completo||"Cadastro")+' · '+escape(e.reason)+'</span><button class="not-duplicate-button" data-not-duplicate-a="'+e.a+'" data-not-duplicate-b="'+e.b+'">Não é duplicata</button></div>';}).join("");
  return '<section class="duplicate-group-card"><div class="duplicate-group-heading"><div><span class="duplicate-group-number">GRUPO '+String(index+1).padStart(2,"0")+'</span><h3>'+g.records.length+' inscrições relacionadas</h3><div class="duplicate-reasons">'+tags+'</div></div><button class="admin-primary" data-merge-group="'+index+'">Mesclar inscrições</button></div><div class="duplicate-people">'+cards+'</div><div class="duplicate-pair-list">'+actions+'</div></section>';
 }).join("");
}
function openMergeDialog(index){
 activeMergeGroup=duplicateGroups[index];if(!activeMergeGroup)return;
 const records=activeMergeGroup.records;
 const optionHTML=records.map(r=>'<option value="'+r.id+'">'+escape(r.nome_completo)+' · '+escape(r.codigo_ingresso)+' · '+date(r.created_at)+'</option>').join("");
 $("#merge-primary").innerHTML=optionHTML;
 document.querySelectorAll("[data-merge-field]").forEach(select=>{
  select.innerHTML=records.map(r=>'<option value="'+r.id+'">'+escape(r.nome_completo)+' · '+escape(({nome_completo:r.nome_completo,cpf:r.cpf,telefone:r.telefone,email:r.email,metodo_pagamento:methodName(r.metodo_pagamento)})[select.dataset.mergeField]||"")+'</option>').join("");
  select.value=records[0].id;
 });
 $("#merge-dialog").showModal();
}
async function saveNotDuplicate(a,b,button){
 button.disabled=true;
 try{await call("admin_exclude_duplicate",{inscricao_a:a,inscricao_b:b});await refresh();alertMsg("Par registrado como não duplicado. Ele não será sugerido novamente.");}
 catch(err){alertMsg(err.message);button.disabled=false;}
}
async function mergeActiveGroup(){
 if(!activeMergeGroup)return;
 const primary=$("#merge-primary").value;
 const duplicateIds=activeMergeGroup.records.map(r=>r.id).filter(id=>id!==primary);
 const field_sources={};document.querySelectorAll("[data-merge-field]").forEach(select=>field_sources[select.dataset.mergeField]=select.value);
 if(!duplicateIds.length)throw new Error("Escolha ao menos uma inscrição para mesclar.");
 if(!window.confirm("Confirma a mesclagem? As inscrições duplicadas serão excluídas e os registros financeiros serão preservados."))return;
 const button=$("#merge-confirm");button.disabled=true;button.textContent="Mesclando...";
 try{await call("admin_merge_duplicates",{primary_id:primary,duplicate_ids:duplicateIds,field_sources});$("#merge-dialog").close();await refresh();alertMsg("Inscrições mescladas com sucesso. Os cadastros duplicados foram excluídos.");}
 catch(err){alertMsg(err.message);button.disabled=false;button.textContent="Mesclar e excluir duplicatas";}
 finally{if(!button.disabled)button.textContent="Mesclar e excluir duplicatas";}
}
function updateAdminCarnetFields(){
 const box=$("#admin-carnet-schedule"),carne=$("#payment-method-select").value==="carne",slots=availableCarnetSlots(),select=$("#admin-carnet-count"),old=Number(select.value||0);
 box.hidden=!carne;select.required=carne;
 if(!carne){for(let i=1;i<=3;i++)$("#admin-date-"+i).required=false;return;}
 select.innerHTML=Array.from({length:slots.length},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' '+(i===0?'parcela':'parcelas')+'</option>').join("");
 select.value=String(old>0&&old<=slots.length?old:slots.length);
 for(let i=1;i<=3;i++){
  const field=$("#admin-date-field-"+i),input=$("#admin-date-"+i),limit=slots[i-1],visible=Boolean(limit)&&Number(select.value)>=i;
  field.hidden=!visible;input.required=visible;
  if(!limit){input.value="";input.required=false;continue;}
  const previous=i>1?$("#admin-date-"+(i-1)).value:"";
  input.min=previous?new Date(new Date(previous+"T00:00:00Z").getTime()+86400000).toISOString().slice(0,10):today();
  input.max=limit;
  if(!input.value||input.value<input.min||input.value>input.max)input.value=recommendedPaymentDate(limit)<input.min?input.min:recommendedPaymentDate(limit);
 }
 $("#admin-carnet-hint").textContent=slots.length<3?"Prazos disponíveis a partir de hoje: "+slots.map(date).join(", ")+". Recomendação: 3 dias antes, antecipando para sexta quando cair no fim de semana.":"Limites: 31/12/2026, 10/01/2027 e 02/02/2027. Recomendação: 3 dias antes, antecipando para sexta quando cair no fim de semana.";
}
function openPaymentMethodDialog(id){
 activePaymentMethodRegistration=rows.find(r=>r.id===id);
 if(!activePaymentMethodRegistration)return;
 $("#payment-method-participant").textContent=activePaymentMethodRegistration.nome_completo;
 $("#payment-method-current").textContent="Forma atual: "+methodName(activePaymentMethodRegistration.metodo_pagamento);
 $("#payment-method-select").value=activePaymentMethodRegistration.metodo_pagamento;
 $("#admin-date-1").value="";$("#admin-date-2").value="";$("#admin-date-3").value="";
 updateAdminCarnetFields();
 $("#admin-carnet-count").value=String(Math.max(1,Math.min(Number(activePaymentMethodRegistration.parcelas||availableCarnetSlots().length),availableCarnetSlots().length)));
 updateAdminCarnetFields();
 $("#payment-method-dialog").showModal();
}
async function savePaymentMethodChange(){
 if(!activePaymentMethodRegistration)return;
 const selected=$("#payment-method-select").value;
 if(selected===activePaymentMethodRegistration.metodo_pagamento&&selected!=="carne"){$("#payment-method-dialog").close();return;}
 const dueDates=selected==="carne"?Array.from({length:Number($("#admin-carnet-count").value)},(_,i)=>$("#admin-date-"+(i+1)).value):[];
 if(selected==="carne"&&(!dueDates.length||dueDates.some((value,i)=>!value||value<today()||value>availableCarnetSlots()[i]||(i>0&&value<=dueDates[i-1])))){alertMsg("Confira a quantidade e as datas-limite do carnê.");return;}
 const button=$("#payment-method-confirm");
 button.disabled=true;button.textContent="Salvando...";
 try{
  await call("admin_change_payment_method",{inscricao_id:activePaymentMethodRegistration.id,method:selected,...(selected==="carne"?{due_dates:dueDates}:{})});
  $("#payment-method-dialog").close();
  const changedName=activePaymentMethodRegistration.nome_completo;
  activePaymentMethodRegistration=null;
  await refresh();
  alertMsg("Forma de pagamento de "+changedName+" alterada para "+methodName(selected)+". Checkouts anteriores não pagos foram desvinculados do Legacy.");
 }catch(err){alertMsg(err.message);}
 finally{button.disabled=false;button.textContent="Salvar alteração";}
}
function openRecordPaymentDialog(partId){
 const registration=rows.find(r=>(r.inscricao_parcelas||[]).some(p=>p.id===partId));
 const part=registration?.inscricao_parcelas?.find(p=>p.id===partId);
 if(!registration||!part)return;
 const paid=installmentPaid(part),credit=installmentCreditApplied(registration,part),balance=Math.max(0,Number(part.valor_centavos)-paid-credit);
 if(balance<=0)return;
 activeInstallmentPayment={registration,part,balance};
 $("#record-payment-participant").textContent=registration.nome_completo;
 $("#record-payment-installment").textContent=part.numero+"ª parcela · Vencimento-limite: "+date(part.vencimento);
 $("#record-payment-remaining").textContent="Saldo desta parcela: "+money(balance);
 $("#record-payment-amount").value=(balance/100).toFixed(2);
 $("#record-payment-amount").max=(balance/100).toFixed(2);
 $("#record-payment-date").value=today();
 $("#record-payment-date").max=today();
 $("#record-payment-dialog").showModal();
}
async function saveRecordPayment(){
 if(!activeInstallmentPayment)return;
 const amount=Math.round(Number($("#record-payment-amount").value)*100),paidDate=$("#record-payment-date").value;
 if(!Number.isInteger(amount)||amount<1||amount>activeInstallmentPayment.balance){alertMsg("Informe um valor válido, até o saldo da parcela.");return;}
 if(!paidDate||paidDate>today()){alertMsg("Informe uma data de pagamento válida.");return;}
 activeInstallmentConfirmation={amount,paidDate};
 $("#installment-confirm-message").textContent="Tem certeza que deseja confirmar o pagamento da parcela "+activeInstallmentPayment.part.numero+" da inscrição de "+activeInstallmentPayment.registration.nome_completo+"?";
 $("#installment-confirm-details").textContent="Valor: "+money(amount)+" · Data do pagamento: "+date(paidDate);
 $("#installment-confirm-dialog").showModal();
}
async function confirmRecordPayment(){
 if(!activeInstallmentPayment||!activeInstallmentConfirmation)return;
 const {amount,paidDate}=activeInstallmentConfirmation;
 const button=$("#installment-confirm-confirm");button.disabled=true;button.textContent="Confirmando...";
 try{
  await call("admin_record_installment_payment",{parcela_id:activeInstallmentPayment.part.id,valor_centavos:amount,data_pagamento:paidDate});
  $("#installment-confirm-dialog").close();
  $("#record-payment-dialog").close();
  const name=activeInstallmentPayment.registration.nome_completo;
  activeInstallmentPayment=null;activeInstallmentConfirmation=null;
  await refresh();
  alertMsg("Pagamento de "+money(amount)+" registrado para "+name+". O saldo foi recalculado.");
 }catch(err){alertMsg(err.message);}
 finally{button.disabled=false;button.textContent="Confirmar pagamento";}
}
function chart(id,type,labels,data,colors){
 if(charts[id])charts[id].destroy();
 if(!window.Chart)return;
 const safeLabels=(labels||[]).map((label,index)=>String(label||"Não informado"));
 const safeData=(data||[]).map(value=>Number(value)||0);
 charts[id]=new Chart(document.getElementById(id),{
  type,
  data:{labels:safeLabels,datasets:[{label:"Participantes",data:safeData,backgroundColor:colors||["#b52b2c","#718064","#d5b789","#474d43","#9c9c90","#d9d6ce","#a75e4b","#8a7d6f"],borderWidth:1}]},
  options:{responsive:true,maintainAspectRatio:false,
   plugins:{legend:{display:true,position:"bottom",labels:{
    boxWidth:10,usePointStyle:true,color:"#50534c",padding:14,font:{size:11,weight:"600"}
   }}},
   scales:type==="bar"?{y:{beginAtZero:true,ticks:{precision:0},grid:{color:"#efede7"}},x:{grid:{display:false}}}:{}
  }
 });
}
function dashboard(){
 const paid=rows.filter(r=>summary(r).paid).length;
 const raised=rows.reduce((sum,r)=>sum+(r.pagamentos||[]).filter(p=>p.status==="pago"&&!(p.provedor==="manual"&&p.metodo_pagamento==="carne")&&!(Array.isArray(p.payload_checkout?.installment_ids)&&p.payload_checkout.installment_ids.length>0)).reduce((a,p)=>a+Number(p.paid_amount_centavos??p.amount_confirmado_centavos??p.valor_centavos??0),0)+(r.inscricao_parcelas||[]).filter(p=>p.status==="paga").reduce((a,p)=>a+Number(p.valor_centavos),0),0);
 $("#stat-total").textContent=rows.length;$("#stat-paid").textContent=paid;$("#stat-pending").textContent=rows.length-paid;$("#stat-raised").textContent=money(raised);
 const gender={},ages={"Rocket (13–17 anos)":0,"Legacy (18–24 anos)":0,"Up (25+ anos)":0};
 const church={"Lagoinha Ceará-Mirim":0,"Outra Lagoinha":0,"Outra igreja":0,"Igreja não informada":0};
 const religion={};
 const religionNames={catolico:"Católico(a)",espirita:"Espírita",umbanda:"Umbanda",kimbanda:"Kimbanda",candomblecista:"Candomblecista",ateu:"Ateu(ateia)",outra:"Outra"};
 rows.forEach(r=>{
  const genderName=({M:"Masculino",F:"Feminino",Outro:"Outro","Prefiro não informar":"Não informado"})[r.genero]||"Não informado";
  gender[genderName]=(gender[genderName]||0)+1;
  if(r.data_nascimento){
   const birth=new Date(r.data_nascimento+"T00:00:00"),now=new Date();
   if(!Number.isNaN(birth.getTime())){
    let age=now.getFullYear()-birth.getFullYear();
    if(now.getMonth()<birth.getMonth()||(now.getMonth()===birth.getMonth()&&now.getDate()<birth.getDate()))age--;
    if(age>=13&&age<=17)ages["Rocket (13–17 anos)"]++;
    else if(age>=18&&age<=24)ages["Legacy (18–24 anos)"]++;
    else if(age>=25)ages["Up (25+ anos)"]++;
   }
  }
  if(r.is_evangelico===true){
   const churchType=String(r.igreja_tipo||"");
   const churchUnit=String(r.igreja_unidade||"");
   const churchName=churchType==="outra_igreja"?"Outra igreja":churchType==="lagoinha"?(churchUnit==="ceara_mirim"?"Lagoinha Ceará-Mirim":churchUnit==="outra_lagoinha"?"Outra Lagoinha":"Igreja não informada"):"Igreja não informada";
   church[churchName]=(church[churchName]||0)+1;
   religion["Evangélico(a)"]=(religion["Evangélico(a)"]||0)+1;
  }else if(r.is_evangelico===false){
   church["Não evangélico(a)"]=(church["Não evangélico(a)"]||0)+1;
   const key=String(r.religiao||"").trim().toLowerCase();
   const custom=String(r.religiao_outra||"").trim();
   const name=key==="outra"?(custom||"Outra"):religionNames[key]||"Não informado";
   religion[name]=(religion[name]||0)+1;
  }else{
   church["Igreja não informada"]++;
   religion["Não informado"]=(religion["Não informado"]||0)+1;
  }
 });
 Object.keys(church).forEach(k=>{if(!church[k])delete church[k];});
 const religionPalette=["#718064","#b52b2c","#d5b789","#718bba","#a75e4b","#8a7d6f","#9c9c90","#474d43","#d97732"];
 chart("gender-chart","doughnut",Object.keys(gender),Object.values(gender));
 chart("age-chart","doughnut",Object.keys(ages),Object.values(ages),["#d97732","#718bba","#718064"]);
 chart("church-chart","doughnut",Object.keys(church),Object.values(church));
 chart("religion-chart","doughnut",Object.keys(religion).length?Object.keys(religion):["Sem respostas"],Object.keys(religion).length?Object.values(religion):[0],Object.keys(religion).map((_,i)=>religionPalette[i%religionPalette.length]));
}
async function call(action,extra={}){const {data}=await sb.auth.getSession(),token=data.session?.access_token;if(!token)throw new Error("Sessão expirada. Entre novamente.");const res=await fetch(API+"/functions/v1/acamp-api",{method:"POST",headers:{"Content-Type":"application/json",apikey:KEY,Authorization:"Bearer "+token},body:JSON.stringify(Object.assign({action},extra))});const json=await res.json().catch(()=>({}));if(!res.ok||json.error)throw new Error(json.error||"Não foi possível realizar a operação.");return json;}
function showLoader(title="Carregando participantes",message="Estamos buscando as inscrições e os pagamentos. Isso pode levar alguns instantes."){const el=$("#admin-loader");$("#admin-loader-title").textContent=title;$("#admin-loader-message").textContent=message;el.hidden=false;el.setAttribute("aria-hidden","false");}
function hideLoader(){const el=$("#admin-loader");el.hidden=true;el.setAttribute("aria-hidden","true");}
async function refresh(){showLoader("Carregando participantes","Estamos buscando as inscrições e os pagamentos. Isso pode levar alguns instantes.");try{const result=await call("admin_list");rows=result.inscricoes||[];excludedPairs=new Set((result.exclusoes||[]).map(x=>pairKey(x.inscricao_a,x.inscricao_b)));dashboard();drawList();}finally{hideLoader();}}
$("#login-form").addEventListener("submit",async e=>{e.preventDefault();$("#login-button").disabled=true;alertMsg("",true);showLoader("Validando acesso","Estamos autenticando sua conta e preparando o painel administrativo.");try{const {error}=await sb.auth.signInWithPassword({email:$("#login-email").value.trim().toLowerCase(),password:$("#login-password").value});if(error)throw error;$("#login-panel").hidden=true;$("#admin-app").hidden=false;$("#welcome-user").textContent="Conectado como "+$("#login-email").value.trim();hideLoader();await refresh();}catch(err){$("#admin-app").hidden=true;$("#login-panel").hidden=false;await sb.auth.signOut();alertMsg(err.message,true);}finally{hideLoader();$("#login-button").disabled=false;}});
$("#logout-button").addEventListener("click",async()=>{await sb.auth.signOut();location.reload();});
function showDashboard(){$("#dashboard-view").hidden=false;$("#inscriptions-view").hidden=true;window.scrollTo({top:0,behavior:"smooth"});}
$("#home-dashboard").addEventListener("click",showDashboard);
$("#show-inscriptions").addEventListener("click",()=>{$("#dashboard-view").hidden=true;$("#inscriptions-view").hidden=false;drawList();window.scrollTo({top:0,behavior:"smooth"});});
$("#back-dashboard").addEventListener("click",showDashboard);
$("#search-name").addEventListener("input",drawList);
$("#status-filter").addEventListener("change",e=>{status=e.target.value;drawList();});
document.querySelectorAll("[data-method]").forEach(btn=>btn.addEventListener("click",()=>{method=btn.dataset.method;document.querySelectorAll("[data-method]").forEach(b=>b.classList.toggle("active",b===btn));$("#status-filter").innerHTML=method==="carne"?' <option value="all">Todos os status</option><option value="paid">Quitado</option><option value="parts-1">1 parcela pendente</option><option value="parts-2">2 parcelas pendentes</option><option value="parts-3">3 parcelas pendentes</option>':'<option value="all">Todos os status</option><option value="paid">Quitado</option><option value="pending">Pendente</option>';status="all";drawList();}));
$("#duplicate-groups").addEventListener("click",async e=>{
 const not=e.target.closest("[data-not-duplicate-a]"),merge=e.target.closest("[data-merge-group]");
 if(not){await saveNotDuplicate(not.dataset.notDuplicateA,not.dataset.notDuplicateB,not);return;}
 if(merge)openMergeDialog(Number(merge.dataset.mergeGroup));
});
$("#merge-cancel").addEventListener("click",()=>$("#merge-dialog").close());
$("#merge-cancel-bottom").addEventListener("click",()=>$("#merge-dialog").close());
$("#merge-primary").addEventListener("change",e=>document.querySelectorAll("[data-merge-field]").forEach(select=>select.value=e.target.value));
$("#merge-form").addEventListener("submit",async e=>{e.preventDefault();try{await mergeActiveGroup();}catch(err){alertMsg(err.message);}});
$("#registration-list").addEventListener("click",async e=>{
 const refund=e.target.closest("[data-refund-returned]");
 if(refund){
  const registration=rows.find(r=>r.id===refund.dataset.refundReturned);
  if(!registration||Number(registration.devolucao_pendente_centavos||0)<=0)return;
  const amount=money(registration.devolucao_pendente_centavos);
  if(!window.confirm("Confirma que a devolução de "+amount+" para "+registration.nome_completo+" já foi realizada? O valor líquido pago será ajustado para "+money(registration.valor_total_centavos)+". Esta ação não transfere dinheiro."))return;
  refund.disabled=true;refund.textContent="Confirmando...";
  try{await call("admin_mark_refund_returned",{inscricao_id:registration.id});await refresh();alertMsg("Devolução de "+amount+" marcada como realizada. O valor pago foi ajustado para "+money(registration.valor_total_centavos)+".");}
  catch(err){alertMsg(err.message);refund.disabled=false;refund.textContent="Marcar como devolvido";}
  return;
 }
 const record=e.target.closest("[data-record-payment]"),cash=e.target.closest("[data-cash]");
 if(record){openRecordPaymentDialog(record.dataset.recordPayment);return;}
 if(!cash)return;cash.disabled=true;
 try{await call("admin_mark_cash_paid",{pagamento_id:cash.dataset.cash});await refresh();alertMsg("Pagamento atualizado com sucesso.");}
 catch(err){alertMsg(err.message);cash.disabled=false;}
});
$("#registration-list").addEventListener("click",e=>{
 const button=e.target.closest("[data-change-method]");
 if(button&&!button.disabled)openPaymentMethodDialog(button.dataset.changeMethod);
});
$("#payment-method-cancel").addEventListener("click",()=>$("#payment-method-dialog").close());
$("#payment-method-select").addEventListener("change",updateAdminCarnetFields);
$("#admin-carnet-count").addEventListener("change",updateAdminCarnetFields);
for(let i=1;i<=3;i++)$("#admin-date-"+i).addEventListener("change",()=>{for(let later=i+1;later<=3;later++)$("#admin-date-"+later).value="";updateAdminCarnetFields();});
$("#payment-method-form").addEventListener("submit",async e=>{e.preventDefault();await savePaymentMethodChange();});
$("#record-payment-cancel").addEventListener("click",()=>$("#record-payment-dialog").close());
$("#record-payment-close").addEventListener("click",()=>$("#record-payment-dialog").close());
$("#record-payment-form").addEventListener("submit",async e=>{e.preventDefault();await saveRecordPayment();});
$("#installment-confirm-cancel").addEventListener("click",()=>$("#installment-confirm-dialog").close());
$("#installment-confirm-cancel-bottom").addEventListener("click",()=>$("#installment-confirm-dialog").close());
$("#installment-confirm-dialog").addEventListener("close",()=>{activeInstallmentConfirmation=null;});
$("#installment-confirm-form").addEventListener("submit",async e=>{e.preventDefault();await confirmRecordPayment();});

$("#download-attendance").addEventListener("click",()=>{
 const JsPDF=window.jspdf?.jsPDF;
 if(!JsPDF){alertMsg("Gerador de PDF indisponível. Atualize a página e tente novamente.");return;}
 try{
  const doc=new JsPDF({orientation:"landscape",unit:"mm",format:"a4",compress:true});
  const pageWidth=doc.internal.pageSize.getWidth(),pageHeight=doc.internal.pageSize.getHeight();
  const margin=12,columns=[68,32,76,34,63],headers=["Participante","Telefone","E-mail","Pagamento","Situação atual"];
  const body=rows.map(r=>{
   const s=summary(r);
   const pay=r.metodo_pagamento==="carne"?s.paidCount+"/"+s.total+" pagas - "+s.pending+" pendentes":s.paid?"QUITADO":s.paidAmount>0?"PARCIAL":"PENDENTE";
   return [r.nome_completo||"",r.telefone||"",r.email||"",methodName(r.metodo_pagamento)||"",pay];
  });
  let y=margin;
  const drawHeader=()=>{
   doc.setFont("helvetica","bold");doc.setFontSize(15);
   doc.text("ACAMP 2027 - LISTA DE PARTICIPANTES",margin,y+5);
   doc.setFont("helvetica","normal");doc.setFontSize(8);
   doc.text("Emitido em "+new Date().toLocaleString("pt-BR")+" | Total: "+body.length,margin,y+11);
   y+=17;
   doc.setFillColor(35,39,35);doc.rect(margin,y,pageWidth-margin*2,8,"F");
   doc.setTextColor(255,255,255);doc.setFont("helvetica","bold");doc.setFontSize(7);
   let x=margin;
   headers.forEach((h,i)=>{doc.text(h,x+2,y+5.3);x+=columns[i];});
   doc.setTextColor(30,30,30);y+=8;
  };
  const drawFooter=()=>{
   doc.setFont("helvetica","normal");doc.setFontSize(7);doc.setTextColor(100,100,100);
   doc.text("ACAMP 2027 - Lista administrativa",margin,pageHeight-6);
   doc.text("Página "+doc.internal.getNumberOfPages(),pageWidth-margin,pageHeight-6,{align:"right"});
  };
  drawHeader();
  if(!body.length){doc.setFontSize(9);doc.text("Nenhum participante cadastrado.",margin,y+7);}
  body.forEach((row,index)=>{
   doc.setFont("helvetica","normal");doc.setFontSize(7);
   const cells=row.map((value,i)=>doc.splitTextToSize(String(value),columns[i]-4));
   const lineCount=Math.max(1,...cells.map(lines=>lines.length));
   const rowHeight=Math.max(8,lineCount*3.5+3);
   if(y+rowHeight>pageHeight-13){drawFooter();doc.addPage();y=margin;drawHeader();}
   if(index%2===1){doc.setFillColor(246,245,240);doc.rect(margin,y,pageWidth-margin*2,rowHeight,"F");}
   let x=margin;
   cells.forEach((lines,i)=>{doc.text(lines,x+2,y+4.5);x+=columns[i];});
   doc.setDrawColor(225,225,220);doc.line(margin,y+rowHeight,pageWidth-margin,y+rowHeight);
   y+=rowHeight;
  });
  drawFooter();
  doc.save("acamp-2027-lista-de-participantes.pdf");
 }catch(error){console.error("Falha ao gerar lista PDF:",error);alertMsg("Não foi possível gerar o PDF da lista. Atualize a página e tente novamente.");}
});
