(()=>{
 'use strict';
 const N=window.ITLAB_TOPOLOGY,C=window.ITLAB_NET_CONSOLE,root=document.getElementById('networkLab');
 const find=id=>root.querySelector('#'+id);
 const stage=find('netStage'),nodes=find('netNodes'),wires=find('netWires'),panel=find('netPanel');
 const physical=find('netPhysical'),roomFrame=find('netPhysicalFrame'),roomStatus=find('netRoomStatus');
 const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const addr=ip=>ip===null||ip===undefined?'':N.formatIP(ip);
 const title=(node)=>N.types[node.type].name+' '+node.serial;
 const creationPoints=[[50,27],[29,55],[20,80],[76,58],[71,29],[51,71],[22,29],[82,81],[52,49]];
 let state=N.create(),selected=null,activePort=null,connecting=null,tab='settings',notice=null,result=null,drag=null,suppressClick=false;
 let deviceTab='parameters',addressMode='manual';
 let view='logical',roomReady=false,importMap=null;
 const consoles=new Map();
 let options={source:'',destination:'',service:'ping'};
 const current=()=>N.getNode(state,selected);
 const option=(value,text,chosen)=>`<option value="${esc(value)}"${value===chosen?' selected':''}>${esc(text)}</option>`;
 const icon=type=>`<span class="net-device-icon net-device-${type}" aria-hidden="true"><i></i></span>`;
 find('netPalette').innerHTML=Object.entries(N.types).map(([type,{name}])=>`<button type="button" data-net-add="${type}">${icon(type)}<span>${name}</span></button>`).join('');

 function roomMessage(data){roomFrame.contentWindow?.postMessage(data,'*');}
 function syncRoom(){
  if(!roomReady||view!=='physical'||root.hidden)return;
  const highlighted=new Set(result?.path||[]);
  roomMessage({
   type:'itlab-room-state',active:true,selected,source:connecting?.from,
   nodes:state.nodes.map(node=>({
    id:node.id,type:node.type,x:node.x,y:node.y,name:window.ITLAB_I18N.translate(title(node)),
    ports:Object.keys(node.ports).map(id=>({id,up:N.portStatus(state,node,id)==='up'}))
   })),
   links:state.links.map(link=>({...link,up:N.linkUp(state,link),path:highlighted.has(link.id)?result.ok?'passed':'failed':null}))
  });
 }
 function showView(next){
  view=next;
  const open=view==='physical';
  stage.hidden=open;physical.hidden=!open;
  find('netLogicalView').setAttribute('aria-pressed',String(!open));
  find('netPhysicalView').setAttribute('aria-pressed',String(open));
  if(!open){if(roomReady)roomMessage({type:'itlab-room-pause'});return;}
  if(!roomFrame.hasAttribute('srcdoc')){
   roomStatus.hidden=false;
   if(importMap)roomFrame.srcdoc=window.ITLAB_PHYSICAL_FRAME(importMap);
   else roomStatus.textContent='3D-вид недоступен. Открой логическую схему.';
  }
  syncRoom();
 }
 window.addEventListener('message',event=>{
  if(event.source!==roomFrame.contentWindow)return;
  const {type,id}=event.data||{};
  if(type==='itlab-room-ready'){
   roomReady=true;roomStatus.hidden=true;find('netRoomFit').disabled=false;syncRoom();
  }
  if(type==='itlab-room-error'){
   roomStatus.hidden=false;roomStatus.textContent='3D-вид недоступен. Открой логическую схему.';
  }
  if(type==='itlab-room-select'&&view==='physical'&&!root.hidden&&N.getNode(state,id))chooseNode(id);
 });
 window.addEventListener('itlab-language-change',syncRoom);

 function renderWires(){
  const lit=new Set(result?.path||[]);
  wires.innerHTML=state.links.map(link=>{
   const a=N.getNode(state,link.a.node),b=N.getNode(state,link.b.node);
   const appearance=lit.has(link.id)?result.ok?'net-path net-path-ok':'net-path net-path-fail':N.linkUp(state,link)?'':'net-link-down';
   return `<line class="${appearance}" x1="${a.x}%" y1="${a.y}%" x2="${b.x}%" y2="${b.y}%"></line>`;
  }).join('');
 }
 function renderStage(){
  const route=find('netCable');
  route.setAttribute('aria-pressed',String(Boolean(connecting)));
  find('netEmpty').hidden=state.nodes.length>0;
  find('netErase').disabled=!state.nodes.length;
  find('netExample').disabled=Boolean(state.nodes.length);
  find('netDeviceCount').textContent=state.nodes.length;
  find('netCableCount').textContent=state.links.length;
  nodes.innerHTML=state.nodes.map(node=>{
   const ip=Object.values(node.ports).find(port=>port.ip!==null);
   const label=node.type==='router'?'L3':node.type==='switch'?'L2':ip?addr(ip.ip):'IPv4';
   const linked=Object.keys(node.ports).some(port=>N.portStatus(state,node,port)==='up');
   return `<button type="button" class="net-node" data-net-node="${node.id}" style="left:${node.x}%;top:${node.y}%" aria-pressed="${node.id===selected}" ${connecting?.from===node.id?'data-cable-source':''}>
     ${icon(node.type)}<span><strong>${title(node)}</strong><small>${label}</small></span><i class="net-link-dot${linked?' is-linked':''}" aria-hidden="true"></i>
    </button>`;
  }).join('');
  renderWires();
  syncRoom();
 }
 function cableList(node){
  const linked=state.links.flatMap(link=>{
   if(link.a.node!==node.id&&link.b.node!==node.id)return [];
   const [local,far]=link.a.node===node.id?[link.a,link.b]:[link.b,link.a];
   return [{id:link.id,local:local.port,remote:far.port,peer:N.getNode(state,far.node),up:N.linkUp(state,link)}];
  });
  if(!linked.length)return '<p class="net-muted">Кабели не подключены.</p>';
  return '<ul class="net-port-list">'+linked.map(link=>`<li><span><b>${link.local}</b><small>${title(link.peer)} · ${link.remote}</small></span><span class="net-link-status ${link.up?'is-up':''}">${link.up?'Есть связь':'Нет связи'}</span><button type="button" class="quiet" data-net-disconnect="${link.id}" title="Отсоединить кабель" aria-label="Отсоединить кабель">×</button></li>`).join('')+'</ul>';
 }
 function field(name,label,value,placeholder='',extra=''){
  return `<label>${label}<input name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false" ${extra}></label>`;
 }
 const statusLabels={up:'Есть связь',down:'Нет связи','administratively down':'Отключён'};
 const checked=value=>value?' checked':'';
 function renderParameters(node){
  const isRouter=node.type==='router';
  const isHost=node.type==='pc'||node.type==='server';
  const port=activePort,config=node.ports[port];
  const status=N.portStatus(state,node,port);
  const portPicker=isHost?'':`<label>Интерфейс<select id="netInterface">${Object.keys(node.ports).map(id=>option(id,id,port)).join('')}</select></label>`;
  const stateLabel=`<div class="net-port-state"><code>${port}</code><b class="${status==='up'?'is-up':''}">${statusLabels[status]}</b></div>`;
  const mode=isHost?`<div class="net-address-mode" role="group" aria-label="Назначение IPv4">
   <button type="button" data-net-address-mode="manual" aria-pressed="${addressMode==='manual'}">Статический</button>
   <button type="button" data-net-address-mode="dhcp" aria-pressed="${addressMode==='dhcp'}">DHCP</button></div>`:'';
  const automatic=isHost&&addressMode==='dhcp',readOnly=automatic?'readonly':'';
  const address=node.type==='switch'?'':`<fieldset class="net-fieldset"><legend>IPv4</legend>
   ${field('ip','IPv4-адрес',addr(config.ip),isRouter?'192.168.10.1':'192.168.10.10',readOnly)}
   ${field('prefix','Маска подсети',N.maskText(config.prefix),'255.255.255.0',readOnly)}
   ${isHost?field('gateway','Шлюз по умолчанию',addr(node.gateway),'192.168.10.1',readOnly)+field('dns','DNS-сервер',addr(node.dns),'192.168.20.10',readOnly):''}
  </fieldset>`;
  const pool=isRouter?`<details id="netPool" class="net-details net-pool"${config.dhcp?' open':''}><summary>Диапазон DHCP</summary>
   <label class="net-toggle"><input type="checkbox" name="dhcp"${checked(config.dhcp)}> DHCP на интерфейсе</label>
   <div class="net-form">
    ${field('first','Первый адрес',addr(config.pool?.first),'Автоматически')}
    ${field('last','Последний адрес',addr(config.pool?.last),'Автоматически')}
    ${field('dns','DNS для клиентов',addr(config.pool?.dns),'192.168.20.10')}
   </div></details>`:'';
  const settings=`<form id="netConfig" class="net-form">
   ${portPicker}${stateLabel}${mode}${address}
   ${isHost?'':`<label class="net-toggle"><input type="checkbox" name="enabled"${checked(config.enabled)}> Порт включён</label>`}
   ${pool}
   <div class="net-row">${automatic?`<button type="button" id="netDhcp" class="primary">Обновить аренду DHCP</button>`:
    `<button type="submit" class="primary">Сохранить</button>`}</div>
  </form>`;
  const routes=isRouter?`<details class="net-details" id="netRoutes"><summary>Статические маршруты <b>${node.routes.length}</b></summary>
   ${node.routes.map((route,index)=>`<div class="net-static-route"><code>${addr(route.subnet)}/${route.prefix} → ${addr(route.via)}</code><button type="button" class="quiet" data-net-route-remove="${index}" aria-label="Удалить маршрут">×</button></div>`).join('')}
   <form id="netRoute" class="net-form">
    ${field('destination','Сеть назначения','','192.168.20.0','required')}
    ${field('prefix','Префикс маршрута','24','','required')}
    ${field('via','Следующий роутер','','10.0.0.2','required')}
    <button type="submit" class="secondary">Добавить маршрут</button>
   </form></details>`:'';
  return `${settings}${routes}
   <section class="net-connected"><h4>Подключения</h4>${cableList(node)}</section>
   <button type="button" id="netRemove" class="quiet net-remove">Удалить устройство</button>`;
 }
 function renderServices(node){
  const records=node.records.map((record,index)=>`<div class="net-static-route"><code>${esc(record.name)} → ${addr(record.ip)}</code><button type="button" class="quiet" data-net-dns-remove="${index}" aria-label="Удалить запись DNS">×</button></div>`).join('');
  return `<form id="netServices" class="net-form">
   <label class="net-toggle"><input type="checkbox" name="http"${checked(node.http)}> HTTP-сервер</label>
   <label class="net-toggle"><input type="checkbox" name="dnsActive"${checked(node.dnsActive)}> DNS-сервер</label>
   <button type="submit" class="primary">Сохранить службы</button>
  </form>
  <section class="net-connected"><h4>Записи DNS (A)</h4>${records}
   <form id="netDns" class="net-form">
    ${field('name','Доменное имя','','itlab.test','required maxlength="253"')}
    ${field('ip','IPv4-адрес','','192.168.20.10','required')}
    <button type="submit" class="secondary">Добавить запись</button>
   </form>
  </section>`;
 }
 function consoleFor(node){
  if(!consoles.has(node.id))consoles.set(node.id,{session:C.create(),log:[],history:[],index:0});
  return consoles.get(node.id);
 }
 function renderConsole(node){
  const consoleView=consoleFor(node);
  const label=C.prompt(node,consoleView.session);
  const help=node.type==='pc'||node.type==='server'?'ipconfig /all':'show ip interface brief';
  return `<div class="net-console">
   <pre class="net-console-output" role="log" data-i18n-skip>${esc(consoleView.log.join('\n'))}</pre>
   <form id="netCommand"><code aria-hidden="true">${esc(label)}</code><input name="command" placeholder="${help}" aria-label="Команда" autocomplete="off" spellcheck="false" maxlength="180"><button type="submit" class="secondary" aria-label="Выполнить команду">↵</button></form>
  </div><p class="net-muted net-console-help">Введи ? для списка команд. Стрелки вверх и вниз листают историю.</p>`;
 }
 function renderConfig(node){
  if(!node)return '<p class="net-muted">Выбери устройство на схеме, чтобы открыть настройки.</p>';
  const sections=[['parameters','Параметры'],...(node.type==='server'?[['services','Службы']]:[]),['console','Консоль']];
  return `<div class="net-selection">${icon(node.type)}<h3>${title(node)}</h3></div>
   <div class="net-device-tabs" role="group" aria-label="Разделы устройства">${sections.map(([id,label])=>`<button type="button" data-net-section="${id}" aria-pressed="${deviceTab===id}">${label}</button>`).join('')}</div>
   ${deviceTab==='console'?renderConsole(node):deviceTab==='services'?renderServices(node):renderParameters(node)}`;
 }
 function renderConnection(){
  if(!connecting.from)return '<p class="net-muted">Нажми на первое устройство.</p>';
  const source=N.getNode(state,connecting.from);
  const free=N.freePorts(state,source.id);
  return `<div class="net-selection">${icon(source.type)}<h3>${title(source)}</h3></div>
   <label>Порт кабеля<select id="netSourcePort">${free.map(port=>option(port,port,connecting.port)).join('')}</select></label>
   <p class="net-muted">Выбери второе устройство на схеме. Его свободный порт подберётся автоматически.</p>`;
 }
 function renderCheck(){
  const hosts=state.nodes.filter(node=>node.type==='pc'||node.type==='server');
  const addresses=state.nodes.flatMap(node=>Object.values(node.ports).filter(config=>config.ip!==null).map(config=>({value:addr(config.ip),name:title(node)})));
  const names=new Set(state.nodes.filter(node=>node.dnsActive).flatMap(node=>node.records.map(record=>record.name)));
  const source=hosts.some(node=>node.id===options.source)?options.source:hosts[0]?.id;
  return `<form id="netTest" class="net-form">
   <label>Отправитель<select name="source">${hosts.length?hosts.map(node=>option(node.id,title(node),source)).join(''):'<option value="">Добавь ПК или сервер</option>'}</select></label>
   <label>Адрес или домен назначения<input name="destination" list="netTargets" placeholder="192.168.20.10 или itlab.test" value="${esc(options.destination)}" autocomplete="off" required></label>
   <datalist id="netTargets">${addresses.map(device=>`<option value="${device.value}">${esc(device.name)}</option>`).join('')}${[...names].map(name=>option(name,name)).join('')}</datalist>
   <label>Проверка<select name="service">${option('ping','Ping (ICMP)',options.service)}${option('http','HTTP',options.service)}${option('dns','DNS',options.service)}</select></label>
   <button type="submit" class="primary" ${hosts.length?'':'disabled'}>Запустить проверку</button>
  </form>
  ${result?`<div class="net-test-result ${result.ok?'is-ok':'is-fail'}" role="status"><strong>${result.ok?'Ответ получен':'Проверка не прошла'}</strong>${result.resolved?`<p>${esc(result.resolved.text)}</p>`:''}<p>${esc(result.text)}</p></div>`:''}`;
 }
 function renderPanel(keepRoutes=false){
  find('netSettings').setAttribute('aria-selected',String(tab==='settings'));
  find('netCheck').setAttribute('aria-selected',String(tab==='check'));
  const markup=connecting?renderConnection():tab==='settings'?renderConfig(current()):renderCheck();
  panel.innerHTML=`<p class="net-notice ${notice?.ok?'is-ok':'is-fail'}" role="status">${notice?esc(notice.text):''}</p>`+markup;
  const routes=find('netRoutes');if(keepRoutes&&routes)routes.open=true;
  const output=panel.querySelector('.net-console-output');if(output)output.scrollTop=output.scrollHeight;
 }
 function render(){renderStage();renderPanel();}
 function select(node){
  if(!node)return;
  selected=node.id;activePort=Object.keys(node.ports)[0];deviceTab='parameters';addressMode=node.ports[activePort].method;
  tab='settings';notice=null;panel.scrollTop=0;
 }
 function report(out,keepRoutes=false){
  notice=out;
  state.log.push(out.text);
  renderStage();renderPanel(keepRoutes);
 }
 function edit(){result=null;}
 function chooseNode(id){
  const node=N.getNode(state,id);
  if(!connecting){select(node);render();return;}
  if(!connecting.from){
   const free=N.freePorts(state,id);
   if(!free.length){report({ok:false,text:'У этого устройства нет свободного порта.'});return;}
   connecting.from=id;connecting.port=free[0];notice=null;render();return;
  }
  const outcome=N.connect(state,connecting.from,id,connecting.port);
  if(outcome.ok){
   connecting=null;edit();select(node);
  }
  report(outcome);
 }
 function reset(next){
  state=next;
  consoles.clear();
  selected=null;activePort=null;connecting=null;tab='settings';notice=result=null;
  options={source:'',destination:'',service:'ping'};
  if(state.nodes.length){
   select(state.nodes.find(node=>node.type==='router'));
   options.destination='192.168.20.10';
  }
  render();
 }
 function requestAddress(){
  const node=current(),port=node.ports.eth0;
  if(port.method!=='dhcp'){
   Object.assign(port,{ip:null,method:'dhcp'});
   node.gateway=node.dns=null;
  }
  addressMode='dhcp';
  const outcome=N.lease(state,selected);
  edit();report(outcome);
 }
 function runCommand(command){
  const node=current(),view=consoleFor(node);
  const cmd=command.trim();
  if(!cmd)return;
  const prefix=C.prompt(node,view.session);
  const outcome=C.run(state,node,view.session,cmd);
  if(outcome.clear)view.log=[];
  else{
   const entry=prefix+' '+cmd;
   const output=outcome.text?window.ITLAB_I18N.translate(outcome.text):'';
   view.log.push(entry+(output?'\n'+output:''));
   if(view.log.length>100)view.log.shift();
   if(outcome.changed||outcome.path)state.log.push(entry+(outcome.text?' · '+outcome.text:''));
  }
  view.history.push(cmd);
  if(view.history.length>100)view.history.shift();
  view.index=view.history.length;
  if(outcome.changed)edit();
  if(outcome.path)result=outcome;
  render();
  find('netCommand').elements.command.focus();
 }
 root.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||!root.contains(button))return;
  const {netAdd,netNode,netDisconnect,netRouteRemove,netSection,netAddressMode,netDnsRemove}=button.dataset;
  if(netSection){
   deviceTab=netSection;notice=null;renderPanel();panel.scrollTop=0;
   if(netSection==='console')find('netCommand').elements.command.focus();
   return;
  }
  if(netAddressMode){
   if(netAddressMode==='dhcp'&&addressMode!=='dhcp')requestAddress();
   if(netAddressMode==='manual'){addressMode='manual';notice=null;renderPanel();}
   return;
  }
  if(netDnsRemove!==undefined){
   current().records.splice(Number(netDnsRemove),1);edit();report({ok:true,text:'Запись DNS удалена.'});return;
  }
  if(netAdd){
   const point=creationPoints.find(([x,y])=>state.nodes.every(node=>Math.hypot(x-node.x,y-node.y)>11));
   const index=state.nodes.length;
   const node=N.add(state,netAdd,...(point||[15+index%4*23,16+Math.floor(index/4)*13]));
   if(!node){report({ok:false,text:'На одной схеме можно разместить до 24 устройств.'});return;}
   connecting=null;edit();select(node);render();return;
  }
  if(netNode){if(!suppressClick||event.detail===0)chooseNode(netNode);suppressClick=false;return;}
  if(netDisconnect){
   state.links=state.links.filter(link=>link.id!==netDisconnect);edit();report({ok:true,text:'Кабель отсоединён.'});return;
  }
  if(netRouteRemove!==undefined){
   current().routes.splice(Number(netRouteRemove),1);edit();report({ok:true,text:'Маршрут удалён.'},true);return;
  }
  switch(button.id){
   case 'netLogicalView':showView('logical');break;
   case 'netPhysicalView':showView('physical');break;
   case 'netRoomFit':if(roomReady)roomMessage({type:'itlab-room-fit'});break;
   case 'netCable':
    connecting=connecting?null:{from:null,port:''};tab='settings';notice=null;render();break;
   case 'netSettings':case 'netCheck':
    tab=button.id==='netCheck'?'check':'settings';connecting=null;notice=null;render();break;
   case 'netExample':reset(N.example());break;
   case 'netErase':
    if(window.confirm(window.ITLAB_I18N.translate('Очистить топологию и настройки?')))reset(N.create());break;
   case 'netRemove':
    consoles.delete(selected);N.remove(state,selected);selected=null;activePort=null;edit();report({ok:true,text:'Устройство удалено.'});break;
   case 'netDhcp':requestAddress();break;
  }
 });
 root.addEventListener('change',event=>{
  if(event.target.id==='netInterface'){activePort=event.target.value;notice=null;renderPanel();}
  if(event.target.id==='netSourcePort'&&connecting)connecting.port=event.target.value;
 });
 root.addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target,values=Object.fromEntries(new FormData(form));
  if(form.id==='netCommand'){runCommand(values.command);return;}
  if(form.id==='netTest'){
   options=values;
   result=values.service==='dns'?N.resolve(state,values.source,values.destination):N.test(state,values.source,values.destination,values.service);
   state.log.push(result.text);notice=null;render();
  }else if(form.id==='netServices'){
   Object.assign(current(),{http:values.http==='on',dnsActive:values.dnsActive==='on'});
   edit();report({ok:true,text:'Службы сохранены.'});
  }else if(form.id==='netConfig'||form.id==='netRoute'||form.id==='netDns'){
   const route=form.id==='netRoute';
   if(form.id==='netConfig'&&addressMode==='dhcp'){requestAddress();return;}
   const settings={...values,enabled:form.elements.enabled?values.enabled==='on':undefined};
   const outcome=route?N.addRoute(current(),values):form.id==='netDns'?N.dnsRecord(current(),values):N.configure(current(),activePort,settings);
   if(outcome.ok){edit();report(outcome,route||find('netRoutes')?.open);}
   else{
    notice=outcome;state.log.push(outcome.text);
    const feedback=panel.querySelector('.net-notice');
    feedback.className='net-notice is-fail';feedback.textContent=outcome.text;
    feedback.scrollIntoView({block:'nearest'});
   }
  }
 });
 root.addEventListener('keydown',event=>{
  if(event.target.form?.id!=='netCommand'||!['ArrowUp','ArrowDown'].includes(event.key))return;
  const view=consoleFor(current());
  view.index=Math.min(view.history.length,Math.max(0,view.index+(event.key==='ArrowUp'?-1:1)));
  event.target.value=view.history[view.index]||'';
  event.preventDefault();
 });
 stage.addEventListener('pointerdown',event=>{
  const element=event.target.closest('[data-net-node]');
  if(!element||connecting||event.button!==0)return;
  suppressClick=false;
  const node=N.getNode(state,element.dataset.netNode);
  drag={element,node,id:event.pointerId,x:event.clientX,y:event.clientY,fromX:node.x,fromY:node.y,moved:false};
 });
 stage.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  if(!drag.moved){
   if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5)return;
   drag.moved=true;drag.element.setPointerCapture(event.pointerId);
  }
  const bounds=stage.getBoundingClientRect();
  const limit=(value,min)=>Math.max(min,Math.min(100-min,value));
  drag.node.x=limit(drag.fromX+(event.clientX-drag.x)/bounds.width*100,(drag.element.offsetWidth/2+5)/bounds.width*100);
  drag.node.y=limit(drag.fromY+(event.clientY-drag.y)/bounds.height*100,(drag.element.offsetHeight/2+5)/bounds.height*100);
  drag.element.style.left=drag.node.x+'%';drag.element.style.top=drag.node.y+'%';renderWires();
 });
 function stopDrag(event){
  if(!drag||event.pointerId!==drag.id)return;
  suppressClick=drag.moved;drag=null;
 }
 stage.addEventListener('pointerup',stopDrag);
 stage.addEventListener('pointercancel',stopDrag);
 stage.addEventListener('pointerleave',event=>{if(drag&&!drag.moved)stopDrag(event);});
 window.ITLAB_NETWORK={
  setImportMap(value){importMap=value;},
  hide(){if(roomReady)roomMessage({type:'itlab-room-pause'});},
  show(){render();},
  report(){
   return ['IT Lab 3D · Топология сети','',...state.nodes.map(node=>title(node)+' · '+Object.entries(node.ports).filter(([,port])=>port.ip!==null).map(([id,port])=>id+' '+addr(port.ip)+'/'+port.prefix).join(', ')),
    '',...state.links.map(link=>title(N.getNode(state,link.a.node))+' '+link.a.port+' ↔ '+title(N.getNode(state,link.b.node))+' '+link.b.port),
    '',...state.log].join('\n');
  }
 };
})();
