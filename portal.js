(()=>{
 'use strict';
 const $=id=>document.getElementById(id),E=window.ITLabExtended||window.ITLabEngine,A=window.ITLAB_ACTIVITIES,I=window.ITLAB_I18N,catalog=window.ITLAB_CATALOG,T=window.ITLAB_TUTORIAL;
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let mode='explore',state=E.create(),selected='Материнская плата',ready=false,picked='RAM',slot='DIMM',tour=-1,tourSeen=0,tourDone=false;
 const iframe=$('viewer'),model=()=>{try{return iframe.contentWindow.ITLAB_MODEL;}catch{return null;}};
 window.addEventListener('message',event=>{
  if(event.source===iframe.contentWindow&&event.data?.type==='itlab-monitor-expanded')
   document.body.classList.toggle('monitor-expanded',event.data.open===true);
 });
 let mentorConfigured=false,mentorHistory=[],mentorRound=0,mentorRequest=null,microSelected='pcb';
 const componentName={RAM:'Оперативная память',SSD:'SSD M.2',GPU:'Видеокарта'};
 const assembly=window.ITLAB_ASSEMBLY,assemblyUI=window.ITLAB_ASSEMBLY_VIEW;
 const networkLab=window.ITLAB_NETWORK;
 const freshAssemblyView=(guided=false)=>({part:'BOARD',wire:'atx',usb:null,tab:'parts',powerOpen:false,guided,following:guided,notice:null});
 let assemblyView=freshAssemblyView(),assemblyAttempt=0;
 const unaidedAssembly=()=>mode==='assembly'&&state.task==='solo';
 const helpLocked=()=>mode==='exam'&&!state.complete||unaidedAssembly();
 function followAssemblyGuide(){
  if(!assemblyView.guided)return;
  const step=assembly.nextBuildStep(state);
  if(!step)return;
  assemblyView.following=true;
  if(step.part){assemblyView.tab='parts';assemblyView.part=step.part;}
  if(step.wire){assemblyView.tab='wires';assemblyView.wire=step.wire;}
 }
 function activityContext(){return{mode,state,E:mode==='assembly'?{...E,hint:assembly.recommended}:E,picked,slot,selected,microPart:selected==='Материнская плата'?window.ITLAB_MICRO_DATA?.find(p=>p.id===microSelected):null};}
 const lessons=window.ITLAB_LESSONS;
 const section=(title,body)=>body?'<section class="knowledge-section"><h4>'+esc(title)+'</h4><p>'+esc(body)+'</p></section>':'';
 function mainKnowledge(){const data=lessons.main[selected];return '<div class="selected-heading"><span>ВЫБРАНО В 3D</span><h2>'+esc(selected)+'</h2></div>'+section('Что это',data.what)+section('Как узнать на модели',data.look)+section('Как работает',data.how)+'<section class="knowledge-section"><h4>С чем связано</h4><div class="knowledge-links">'+data.links.map(name=>'<button class="chip" data-focus="'+esc(name)+'">'+esc(name)+' ↗</button>').join('')+'</div></section>'+section('Если есть проблема',data.fault)+section('Пример',data.example)+(selected==='Материнская плата'?'<button id="lessonBoard" class="primary full">Рассмотреть мелкие компоненты →</button>':'')+'<button data-ask-selected class="secondary full">Спросить наставника об этой детали</button><button id="beginTour" class="quiet full">▶ Как запускается компьютер</button>';}
 function showSelection(name){if(mode!=='explore'||tour>=0)return;const row=catalog.find(p=>p[0]===name);$('selectionNotice').innerHTML='<strong>'+esc(name)+'</strong><span>'+esc(row[1])+'. Разбор открыт справа →</span>';$('selectionNotice').hidden=false;$('lessonPanel').parentElement.scrollTop=0;}
 function sync(){
  const m=model(),full=mode==='assembly';
  const network=mode==='network';
  $('hardwareLab').hidden=network;
  $('networkLab').hidden=!network;
  if(!network)networkLab.hide();
  document.body.classList.toggle('workshop-network',network);
  const solo=unaidedAssembly();
  const guide=full&&assemblyView.guided&&assemblyView.following?assembly.nextBuildStep(state):null;
  $('assemblyRemovalZone').hidden=true;
  const usbTab=full&&assemblyView.tab==='usb';
  m?.setState(state,full?assembly.monitorDisplay(state):null,guide?.action,usbTab?assemblyView.usb:null,assemblyAttempt);
  if(usbTab)m?.configureDrag({parts:[],enabled:false,showTargets:false});
  else if(full){
   const part=assembly.parts[assemblyView.part],wire=assembly.cables[assemblyView.wire];
   const hardware=assemblyView.tab==='parts';
   const basePart=['BOARD','PSU','FANS'].includes(assemblyView.part);
   const control=guide?.anchor?{action:guide.action,label:guide.marker}:null;
   const displayOnly=assemblyView.following&&(state.complete||guide&&!control&&!guide.part&&!guide.wire);
   const remove=!guide&&hardware&&state.panelOpen&&assembly.has(state,assemblyView.part);
   const target=control?guide.anchor:displayOnly?null:hardware?(!remove&&(basePart||state.boardInstalled)?part.slot:null):wire.needs.every(id=>assembly.has(state,id))?wire.name:null;
   const showTargets=!solo&&(!!control||state.panelOpen||!hardware&&assemblyView.wire==='monitor');
   const canSnap=hardware&&!remove&&target!==null&&!assembly.installationIssue(state,assemblyView.part,target);
   $('assemblyRemovalZone').hidden=!remove;
   m?.configureDrag({enabled:!displayOnly&&(!!control||state.panelOpen||!hardware&&!solo),parts:hardware&&(!guide||guide.part)?[assemblyView.part]:[],targetSlot:solo?null:target,manualSlots:solo&&hardware?assembly.availableMounts(state):null,showTargets,wire:hardware||control||displayOnly||solo?null:assemblyView.wire,remove,canSnap:!solo&&canSnap,control,guided:!!guide});
  }else m?.configureDrag?.({enabled:['repair','fault','experiment','exam'].includes(mode)&&!state.complete,parts:['RAM','SSD','GPU'],showTargets:mode!=='exam'});
  const locked=helpLocked();
  m?.setMicroEnabled?.(!locked&&!full);
  $('hint').disabled=locked;$('openCatalog').disabled=locked;$('openMentor').disabled=locked;
  $('openBoard').disabled=!ready||locked||(full&&!state.boardInstalled);
  $('startTutorial').disabled=!ready||locked;
  try{const data=iframe.contentDocument.body.dataset;data.exam=String(locked);data.assembly=String(full);}catch{}
  renderDisplay();
 }
 function focus(name){selected=name;if(name!=='Материнская плата')microSelected='pcb';model()?.focus(name);renderCatalog();if(mode==='explore'&&tour<0)renderLesson();}
 function feedback(text,ok=null){$('feedback').textContent=text;$('feedback').className=ok===null?'':ok?'success':'error';}
 function log(){return state.log;}
 function openUsb(device=assemblyView.usb){
  if(mode!=='assembly'||device!==null&&!Object.hasOwn(assembly.usbDevices,device))return;
  assemblyView.tab='usb';assemblyView.usb=device;assemblyView.following=false;
  sync();model()?.showUsbPorts();renderLesson();
 }
 function chooseAssembly(button){
  const {assemblyTab,assemblyPart,assemblyWire}=button.dataset;
  const field=assemblyTab?'tab':assemblyPart?'part':'wire';
  const value=assemblyTab||assemblyPart||assemblyWire;
  assemblyView[field]=value;
  const step=assemblyView.guided&&assembly.nextBuildStep(state);
  assemblyView.following=Boolean(step&&(step.part&&assemblyView.tab==='parts'&&assemblyView.part===step.part||step.wire&&assemblyView.tab==='wires'&&assemblyView.wire===step.wire));
  sync();
  model()?.focus('');
  renderLesson();
  $('lessonPanel').querySelector(`[data-assembly-${field}="${value}"]`)?.focus({preventScroll:true});
 }
 function renderJournal(){const rows=log();$('journalCount').textContent=rows.length;$('journalEmpty').hidden=rows.length>0;$('journalList').innerHTML=rows.map(x=>`<li class="${x.ok?'ok':'bad'}">${esc(x.text)}</li>`).join('');}
 function renderDisplay(){
  const energized=tour>=0||state.power;
  $('powerToggle').hidden=mode!=='explore';$('powerToggle').setAttribute('aria-pressed',energized);$('powerLabel').textContent=energized?'Обесточить':'Подать питание';
  $('miniDisplay').classList.toggle('on',state.power);
  $('miniDisplay').classList.toggle('screen-in-3d',mode==='assembly');
  let screen='Нет сигнала',cls='off',status=state.power?'ПК включён':'ПК выключен';
  if(mode==='assembly'){
   const phase=assembly.display(state),result=assembly.post[phase],monitor=assembly.monitorDisplay(state,phase);
   status=unaidedAssembly()?(state.power?'ПК включён':'ПК выключен'):result.status;
   screen=monitor.title;
   if(phase==='off'&&assembly.live(state)&&state.wiring.atx)status='Дежурное питание';
   if(monitor.kind==='firmware'){cls='';screen=monitor.title+'<br>'+monitor.detail;}
   if(monitor.kind==='desktop'){cls='desktop';screen='<strong>'+monitor.title+'</strong><small>'+monitor.detail+'</small>';}
  }
  else if(tour>=0){status=tour<2?'Дежурное питание':tour<7?'Запуск ПК':'ПК работает';if(tour>=5){cls='';screen=tour===5?'UEFI<br>Графика готова':tour===6?'UEFI Boot Manager<br>SSD → загрузчик ОС':'<strong>Система готова</strong><small>RAM: ОС и рабочие данные</small>';if(tour>=7)cls='desktop';}}
  else if(tourDone&&state.power){cls='desktop';screen='<strong>Система готова</strong><small>RAM: ОС и рабочие данные</small>';}
  else if(state.power&&(!state.ramInstalled||state.gpuInstalled===false)){cls='off';screen='Нет изображения';status='Вентиляторы работают';}
  else if(state.power&&!state.ssdInstalled){cls='';screen='UEFI<br>Загрузчик не найден';status='Загрузка остановлена';}
  else if(state.power){cls='desktop';screen='<strong>Система готова</strong><small>RAM, SSD, GPU обнаружены</small>';}
  $('displayContent').className='display-content '+cls;$('displayContent').innerHTML=screen;$('sceneState').textContent=status;
 }
 const button=(a,text,cls='tool')=>`<button class="${cls}" data-action="${a}" ${state.complete?'disabled':''}>${text}</button>`;
 function facts(){return `<dl class="facts"><div><dt>Питание</dt><dd>${state.power?'включено':'выключено'}</dd></div><div><dt>RAM / SSD</dt><dd>${state.ramInstalled?'✓':'—'} / ${state.ssdInstalled?'✓':'—'}</dd></div></dl>`;}
 function renderTour(){const s=T[tour];return `<div class="tour-header"><span class="tour-count">${String(tour+1).padStart(2,'0')} / ${T.length}</span><button id="exitTour" class="icon-btn" aria-label="Закрыть туториал">×</button></div><p class="eyebrow">${s.parallel?'ВО ВРЕМЯ РАБОТЫ':'КАК ЗАПУСКАЕТСЯ КОМПЬЮТЕР'}</p><h2 class="tour-heading">${s.title}</h2><p class="tour-copy">${s.text}</p><div class="tour-nav"><button id="prevTour" class="secondary" ${tour===0?'disabled':''} aria-label="Предыдущий шаг">←</button><button id="nextTour" class="primary">${tour===T.length-1?'Завершить ✓':'Дальше →'}</button></div><div class="tour-dots" aria-label="Шаги туториала">${T.map((x,i)=>`<button data-tour="${i}" class="${i===tour?'active':i<=tourSeen?'seen':''}" ${i>tourSeen?'disabled':''} aria-label="Шаг ${i+1}: ${x.title}" ${i===tour?'aria-current="step"':''}></button>`).join('')}</div><p class="tour-part">${s.part}</p><div class="power-meter" aria-label="Учебные индикаторы питания"><span class="on">5VSB</span><span class="${s.power?'on':''}">12V</span><span class="${s.power?'on':''}">5V</span><span class="${s.power?'on':''}">3.3V</span></div><p class="tour-note">Схема условная. Питание и работа нескольких узлов происходят параллельно.</p>`;}
 function renderLesson(){
  if(mode==='network'){networkLab.show();return;}
  if(tour>=0){$('lessonPanel').innerHTML=renderTour();return;}
  if(mode==='assembly'){
   const previous=$('lessonPanel').querySelector('.assembly-power');
   const step=assemblyView.guided&&assemblyView.following&&assembly.nextBuildStep(state);
   assemblyView.powerOpen=Boolean(step?.power||previous?.open);
   $('lessonPanel').innerHTML=assemblyUI.render(state,assemblyView);
   return;
  }
  const activity=A?.render(activityContext());if(activity!==null&&activity!==undefined){$('lessonPanel').innerHTML=activity;return;}
  let html='';
  if(mode==='explore')html=mainKnowledge();
  if(mode==='repair')html=`<p class="eyebrow">СБОРКА В 3D</p><h2>Собери компьютер</h2>${assemblyUI.taskSelector('quick')}<p class="lesson-copy">Перетащи детали в разъёмы. Кнопки — второй способ установки.</p>${facts()}<div class="action-grid">${button('powerOff','Выключить ПК')}${button('openPanel','Снять панель')}</div>${A.components(picked,slot)}<ol class="mini-steps"><li class="${state.ramInstalled?'done':''}">RAM</li><li class="${state.ssdInstalled?'done':''}">SSD</li><li class="${state.gpuInstalled?'done':''}">Видеокарта</li></ol><div class="action-grid">${button('closePanel','Вернуть панель')}${button('powerOn','Включить ПК')}${button('checkDisplay','Проверить экран')}</div>${button('finish','Завершить сборку','primary full')}`;
  if(state.complete)html+=`<div class="complete-box"><h3>Практика пройдена ✓</h3><p>Действий: ${state.log.length}. Ошибок: ${state.errors}.</p></div>`;
  if(mode!=='explore')html+='<button id="restart" class="quiet full">Повторить ↻</button>';
  $('lessonPanel').innerHTML=html;
 }
 function resetViewer(){try{iframe.contentDocument.getElementById('reset').click();}catch{}model()?.focus('');}
 function changeMode(next,options={}){$('selectionNotice').hidden=true;model()?.setTutorial?.(-1);tour=-1;tourDone=false;mode=next;state=mode==='assembly'?assembly.create(options.task):E.create(mode,options);if(mode==='assembly'){assemblyAttempt++;assemblyView=freshAssemblyView(state.task==='build');followAssemblyGuide();}mentorRound++;mentorRequest?.abort();mentorHistory=[];$('mentorMessages').textContent='';if($('mentorDialog').open)$('mentorDialog').close();if($('catalogDialog').open)$('catalogDialog').close();if(mode!=='network')resetViewer();sync();document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('active',(b.dataset.mode===mode || mode==='repair'&&b.dataset.mode==='assembly'));b.setAttribute('aria-pressed',(b.dataset.mode===mode || mode==='repair'&&b.dataset.mode==='assembly'));});renderLesson();renderJournal();feedback(mode==='explore'?'Выбери деталь или запусти туториал.':mode==='exam'?'Самостоятельная попытка началась. Подсказки отключены.':mode==='assembly'?assembly.recommended(state):E.hint(state));if(mode==='repair')focus('Оперативная память');}
 function setTour(index){$('selectionNotice').hidden=true;tour=Math.max(0,Math.min(T.length-1,index));tourSeen=Math.max(tourSeen,tour);const s=T[tour];state.power=s.power;state.complete=false;selected=s.part;sync();model()?.setTutorial?.(tour);renderLesson();renderCatalog();feedback(s.parallel?'Сеть и охлаждение работают параллельно с остальными узлами.':'Нажми «Дальше», чтобы увидеть следующий этап.');if(!state.log.some(x=>x.tutorial===tour))state.log.push({tutorial:tour,text:`${tour+1}. ${s.title}`,ok:true});renderJournal();}
 function startTour(){if(helpLocked())return;changeMode('explore');tourSeen=0;tourDone=false;setTour(0);}
 function finishTour(){model()?.setTutorial?.(-1);tour=-1;tourDone=true;state.complete=true;state.power=true;sync();renderLesson();feedback('Готово. Теперь можешь обесточить ПК или перейти к практике.',true);state.log.push({text:'Все 10 шагов туториала пройдены.',ok:true});renderJournal();}
 function stopTour(){model()?.setTutorial?.(-1);tour=-1;tourDone=false;sync();renderLesson();feedback('Можно свободно изучать детали.');}
 function powerOff(){model()?.setTutorial?.(-1);tour=-1;tourDone=false;state.power=false;state.complete=false;sync();renderLesson();feedback('RAM теряет рабочие данные без питания. Файлы на SSD сохраняются.');state.log.push({text:'Питание отключено. Рабочие данные RAM очищены; SSD сохраняет файлы.',ok:true});renderJournal();}
 function renderCatalog(){const query=$('search').value.trim().toLocaleLowerCase('ru'),matches=catalog.filter(r=>(r.join(' ')+' '+I.translate(r.join(' '),'kk')).toLocaleLowerCase('kk').includes(query));$('parts').innerHTML=matches.length?matches.map(r=>`<button class="part-button ${r[0]===selected?'active':''}" data-part="${esc(r[0])}" role="listitem"><span>${String(catalog.indexOf(r)+1).padStart(2,'0')}</span>${esc(r[0])}</button>`).join(''):'<p class="empty">Ничего не найдено.</p>';const p=catalog.find(r=>r[0]===selected)||catalog[2];$('partDetail').innerHTML=`<p class="eyebrow">${esc(p[1])}</p><h3>${esc(p[0])}</h3><p>${esc(p[2])}</p><details><summary>Что важно понимать</summary><p class="common">${esc(p[3])}</p></details><button class="quiet" id="locatePart">Показать в 3D ↗</button>`;}
 function performAction(action,target='',connector=''){const result=(mode==='assembly'?assembly:E).act(state,action,target,connector);if(mode==='assembly'){assemblyView.notice=!result.ok||action==='checkDisplay'||action==='inspectCable'||action==='powerOn'&&result.passed===false?{text:result.text,ok:result.passed===true}:null;if(action==='finish'||result.ok&&!['inspectCable','checkDisplay','connectUsb','disconnectUsb'].includes(action))followAssemblyGuide();}sync();if(result.ok&&mode!=='exam'&&mode!=='assembly'){const names={installRAM:'Оперативная память',installSSD:'SSD M.2',installGPU:'Видеокарта',removeRAM:'Оперативная память',removeSSD:'SSD M.2',removeGPU:'Видеокарта',checkMemory:'Оперативная память',checkStorage:'SSD M.2',connectCable:'Сетевой кабель',disconnectCable:'Сетевой кабель',checkLink:'Сетевой кабель',dhcp:'Роутер',powerOn:'Кулер процессора',openPanel:'Боковая панель',closePanel:'Боковая панель'};if(names[action])focus(names[action]);}feedback(result.text,result.ok?(result.passed===false?null:true):false);renderLesson();renderJournal();return result;}
 document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>changeMode(b.dataset.mode)));
 $('startTutorial').addEventListener('click',startTour);
 $('powerToggle').addEventListener('click',()=>{if(tour>=0||state.power)powerOff();else startTour();});
 $('lessonPanel').addEventListener('change',e=>{if(e.target.id==='assemblyTask'){const task=e.target.value;changeMode(task==='quick'?'repair':'assembly',{task});return;}if(e.target.id==='component'){picked=e.target.value;focus(componentName[picked]);}if(e.target.id==='socket'){slot=e.target.value;focus('Материнская плата');}if(e.target.id==='caseSelect')changeMode('fault',{caseId:e.target.value});});
 $('lessonPanel').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(mode==='assembly'&&(b.id==='assemblyGuideToggle'||b.id==='assemblyShowStep')){if(b.id==='assemblyGuideToggle')assemblyView.guided=!assemblyView.guided;followAssemblyGuide();sync();renderLesson();$('assemblyGuideToggle')?.focus({preventScroll:true});return;}if(mode==='assembly'&&b.dataset.assemblyUsb){openUsb(b.dataset.assemblyUsb);return;}if(mode==='assembly'&&b.dataset.usbPort){performAction('connectUsb',assemblyView.usb,b.dataset.usbPort);return;}if(mode==='assembly'&&(b.dataset.assemblyPart||b.dataset.assemblyWire||b.dataset.assemblyTab)){chooseAssembly(b);return;}if(b.dataset.tour!==undefined){setTour(Number(b.dataset.tour));return;}if(b.dataset.focus){focus(b.dataset.focus);return;}if(b.id==='lessonBoard'){openBoard();return;}if(b.hasAttribute('data-ask-selected')){openMentor();$('mentorQuestion').value='Объясни, как работает '+(activityContext().microPart?.name||selected);return;}if(b.id==='beginTour'){startTour();return;}if(b.id==='prevTour'){setTour(tour-1);return;}if(b.id==='nextTour'){if(tour===T.length-1)finishTour();else setTour(tour+1);return;}if(b.id==='exitTour'){stopTour();return;}if(b.id==='moreDetail'){$('catalogDialog').showModal();return;}if(b.id==='restart'){if(mode==='assembly'){changeMode(mode,{task:state.task});return;}changeMode(mode,mode==='exam'?{caseId:E.CASES[Math.floor(Math.random()*E.CASES.length)].id}:state.caseId?{caseId:state.caseId}:{});return;}if(b.dataset.action){let a=b.dataset.action;if(a==='install')a='install'+picked;const destination=$('assemblyDestination')?.value||'';if(unaidedAssembly()&&a.startsWith('install'))performAction(a,destination);else performAction(a,b.dataset.target||slot,destination);}});
 $('openCatalog').addEventListener('click',()=>$('catalogDialog').showModal());$('closeCatalog').addEventListener('click',()=>$('catalogDialog').close());
 $('parts').addEventListener('click',e=>{const b=e.target.closest('[data-part]');if(b)focus(b.dataset.part);});
 $('partDetail').addEventListener('click',e=>{if(e.target.closest('#locatePart')){focus(selected);$('catalogDialog').close();}});
 $('search').addEventListener('input',renderCatalog);
 $('hint').addEventListener('click',()=>{if(helpLocked())return;const r=(mode==='assembly'?assembly:E).act(state,'requestHint');feedback(tour>=0?T[tour].text:mode==='explore'?'Выбери деталь. Для запуска по шагам нажми «Как запускается ПК».':r.text);renderJournal();});
 $('aboutButton').addEventListener('click',()=>$('about').showModal());$('closeAbout').addEventListener('click',()=>$('about').close());
 const microList=[...window.ITLAB_MICRO_DATA].sort((a,b)=>a.id==='pcb'?-1:b.id==='pcb'?1:0);
 function updateCovers(coversOff){$('microCovers').textContent=coversOff?'Вернуть радиаторы':'Снять радиаторы';}
 const boardWalkthrough=window.createBoardWalkthrough(()=>model()?.microInspector,updateCovers);
 function renderMicroList(){const q=$('microSearch').value.trim().toLowerCase();$('microSelect').innerHTML=microList.filter(p=>(p.name+' '+p.category+' '+I.translate(p.name+' '+p.category,'kk')).toLowerCase().includes(q)).map(p=>`<option value="${esc(p.id)}" ${p.id===microSelected?'selected':''}>${esc(p.name)}</option>`).join('');}
 function renderMicroCard(data,reason){if(reason!=='covers')boardWalkthrough.showDetails();microSelected=data.id;const position=microList.findIndex(p=>p.id===data.id),info={...data,...lessons.micro[data.id]};$('microCard').innerHTML='<div class="selected-heading"><span>ВЫБРАНО В 3D · '+(position+1)+' / '+microList.length+'</span><h3>'+esc(data.name)+'</h3></div>'+section('Что это',info.what)+section('Как узнать',info.look)+section('Как работает при питании',data.powered+' '+data.detail)+'<section class="knowledge-section"><h4>С чем работает</h4><div class="knowledge-links">'+info.links.map(id=>'<button class="chip" data-micro-link="'+esc(id)+'">'+esc(microList.find(p=>p.id===id).name)+' ↗</button>').join('')+'</div></section>'+section('Если сломается',info.fault)+section('На примере',info.example)+'<button data-micro-ask class="secondary full">Спросить наставника об этой детали</button>';$('microCovers').textContent=data.coversOff?'Вернуть радиаторы':'Снять радиаторы';renderMicroList();$('microCard').scrollTop=0;}
 async function openBoard(id='pcb'){if(!ready||helpLocked())return;if($('catalogDialog').open)$('catalogDialog').close();selected='Материнская плата';renderCatalog();if(mode==='explore'&&tour<0)renderLesson();$('microSearch').value='';if(!$('boardDialog').open)$('boardDialog').showModal();boardWalkthrough.showDetails();try{const opened=await model().microInspector.open($('microCanvas'),{onSelect:renderMicroCard});if(opened&&id!=='pcb')model().microInspector.focus(id);}catch{$('microCanvas').textContent='Не удалось открыть крупный осмотр. Попробуй обновить страницу.';}}
 $('openBoard').addEventListener('click',()=>openBoard());$('closeBoard').addEventListener('click',()=>$('boardDialog').close());$('boardDialog').addEventListener('close',()=>{boardWalkthrough.showDetails();model()?.microInspector.close();});
 $('microCard').addEventListener('click',event=>{const link=event.target.closest('[data-micro-link]');if(link){$('microSearch').value='';model()?.microInspector.focus(link.dataset.microLink);}if(event.target.closest('[data-micro-ask]')){openMentor();$('mentorQuestion').value='Объясни, как работает '+activityContext().microPart.name;}});
 $('microOverview').addEventListener('click',()=>model()?.microInspector.overview());$('microCovers').addEventListener('click',()=>model()?.microInspector.toggleCovers());$('microSearch').addEventListener('input',renderMicroList);$('microSelect').addEventListener('change',e=>model()?.microInspector.focus(e.target.value));
 function nextMicro(delta){const i=microList.findIndex(p=>p.id===microSelected);model()?.microInspector.focus(microList[(i+delta+microList.length)%microList.length].id);}
 $('microNext').addEventListener('click',()=>nextMicro(1));$('microPrev').addEventListener('click',()=>nextMicro(-1));
 window.addEventListener('message',event=>{if(event.source===iframe.contentWindow&&event.data?.type==='itlab-micro-selection'&&microList.some(p=>p.id===event.data.id))openBoard(event.data.id);});
 function mentorMessage(role,text,source=''){const div=document.createElement('div');div.className='mentor-message '+role;const heading=document.createElement('strong');heading.textContent=role==='user'?'Ты':source==='openai'?'ИИ-наставник':'Учебный наставник · без ИИ';const paragraph=document.createElement('p');paragraph.textContent=text;if(role==='user'||source==='openai')paragraph.dataset.i18nSkip='';div.append(heading,paragraph);$('mentorMessages').append(div);$('mentorMessages').scrollTop=$('mentorMessages').scrollHeight;}
 async function mentorStatus(){mentorConfigured=false;if(/^https?:$/.test(location.protocol))try{const response=await fetch('/api/mentor/status',{signal:AbortSignal.timeout(7000)});if(response.ok)mentorConfigured=Boolean((await response.json()).configured);}catch{}$('mentorStatus').textContent=mentorConfigured?'ИИ-наставник · OpenAI':'Встроенные подсказки · без ИИ';$('openMentor').textContent=mentorConfigured?'ИИ-наставник':'Наставник';$('mentorConnection').classList.toggle('connected',mentorConfigured);$('mentorConnection').innerHTML=mentorConfigured?'<strong>Живой ИИ подключён</strong><p>Модель получает твой вопрос, выбранную деталь и наблюдаемые результаты проверок.</p>':'<strong>Живой ИИ не подключён</strong><p>API-ключ пока не добавлен. Ниже работают подсказки по готовым правилам: они не могут отвечать на любые вопросы как живая модель.</p>';document.querySelector('.mentor-note').textContent=mentorConfigured?'Вопрос и наблюдаемое состояние стенда отправляются в OpenAI. В самостоятельной проверке помощь отключена.':'Встроенные подсказки учитывают состояние стенда. Живой ИИ заработает после добавления ключа в секреты сайта.';}
 function openMentor(){if(helpLocked())return;$('mentorSelected').textContent='Выбрано: '+(activityContext().microPart?.name||selected);$('mentorDialog').showModal();if(!$('mentorMessages').children.length)mentorMessage('assistant','Выбери деталь и спроси, что это, как она работает или с чем связана.');mentorStatus();}
 $('openMentor').addEventListener('click',openMentor);
 $('closeMentor').addEventListener('click',()=>$('mentorDialog').close());
 document.querySelectorAll('[data-mentor-question]').forEach(b=>b.addEventListener('click',()=>{$('mentorQuestion').value=b.dataset.mentorQuestion;$('mentorForm').requestSubmit();}));
 $('mentorForm').addEventListener('submit',async event=>{event.preventDefault();if(helpLocked())return;const question=$('mentorQuestion').value.trim();if(!question)return;const round=mentorRound;mentorMessage('user',question);$('mentorQuestion').value='';$('mentorSend').disabled=true;let answer='',source='builtin';try{if(mentorConfigured&&/^https?:$/.test(location.protocol)){const snapshot=E.snapshot(state);snapshot.title=activityContext().microPart?.name||selected;const component=activityContext().microPart?{...activityContext().microPart,...lessons.micro[microSelected]}:lessons.main[selected];snapshot.component={name:snapshot.title,what:component.what,how:component.how||component.powered,example:component.example};mentorRequest=new AbortController();const timeout=setTimeout(()=>mentorRequest?.abort(),22000);try{const response=await fetch('/api/mentor',{method:'POST',headers:{'Content-Type':'application/json'},signal:mentorRequest.signal,body:JSON.stringify({question,language:I.language,context:{...snapshot,...snapshot.known,lastActions:snapshot.recentActions},selectedPart:selected,history:mentorHistory.slice(-8)})});const result=await response.json();if(response.ok){answer=result.answer;source='openai';}else if(result.code==='mentor_not_configured'){mentorConfigured=false;answer=A.builtIn(question,activityContext());}else answer='ИИ сейчас недоступен. '+A.builtIn(question,activityContext());}finally{clearTimeout(timeout);}}else answer=A.builtIn(question,activityContext());}catch{answer='Подключение не ответило. '+A.builtIn(question,activityContext());}finally{$('mentorSend').disabled=false;}if(round!==mentorRound)return;mentorMessage('assistant',answer,source);mentorHistory.push({role:'user',content:question},{role:'assistant',content:answer});(mode==='assembly'?assembly:E).act(state,'requestHint');renderJournal();});
 $('saveReport').addEventListener('click',()=>{
  const names={assembly:mode==='assembly'?assembly.tasks[state.task].title:'',explore:'Исследование и запуск ПК',repair:'Сборка ПК',fault:'Поиск неисправности',experiment:'Что будет, если',exam:'Самостоятельная проверка'};
  const review=state.complete&&mode!=='assembly'&&E.examFeedback?E.examFeedback(state):null;
  const text=mode==='network'?networkLab.report():['IT Lab 3D — отчёт','Маршрут: '+names[mode],'Статус: '+(state.complete?'завершено':'в процессе'),'',
   ...log().map((row,index)=>(index+1)+'. '+(row.ok?'✓':'Ошибка:')+' '+row.text),'',
   ...(review?[review.summary,...review.items]:[]),'RAM: '+(state.power&&state.ramInstalled?'данные текущей работы':'без рабочих данных'),
   '', 'Учебная самостоятельная практика, не официальная аттестация.'].join('\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF'+I.translate(text)],{type:'text/plain;charset=utf-8'}));
  const download=document.createElement('a');download.href=url;download.download='IT-Lab-3D-report.txt';download.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 window.addEventListener('message',e=>{if(e.source!==iframe.contentWindow||!e.data)return;if(e.data.type==='itlab-usb'&&mode==='assembly'){const {action,value}=e.data;if(action==='open')openUsb();if(action==='select')openUsb(value);if(action==='connect'&&assemblyView.tab==='usb')performAction('connectUsb',assemblyView.usb,value);return;}if(e.data.type==='itlab-monitor'&&mode==='assembly'){const action=e.data.action;if(action==='monitorPower'||action==='monitorInput')performAction(action);if(action==='monitorCable')performAction(state.wiring.monitor?'detachCable':'attachCable','monitor','HDMI');return;}if(e.data.type==='itlab-ready'){ready=true;$('readyDot').classList.add('ready');$('readyLabel').textContent='3D готово';$('startTutorial').disabled=false;sync();}if(e.data.type==='itlab-selection'&&catalog.some(r=>r[0]===e.data.name)){selected=e.data.name;if(selected!=='Материнская плата')microSelected='pcb';renderCatalog();if(mode==='explore'&&tour<0){renderLesson();showSelection(selected);}}if(e.data.type==='itlab-remove'&&mode==='assembly'&&assemblyView.tab==='parts'&&e.data.component===assemblyView.part){performAction('remove'+e.data.component);return;}if(e.data.type==='itlab-assembly-control'&&mode==='assembly'&&assemblyView.guided&&assemblyView.following){const step=assembly.nextBuildStep(state);if(step?.anchor&&step.action===e.data.action)performAction(step.action);return;}if(e.data.type==='itlab-wire-click'&&mode==='assembly'&&!unaidedAssembly()&&assemblyView.tab==='wires'&&e.data.key===assemblyView.wire){const key=assemblyView.wire;performAction(state.wiring[key]?'detachCable':'attachCable',key);return;}if(e.data.type==='itlab-drop'&&mode==='assembly'&&assemblyView.tab==='parts'&&e.data.component===assemblyView.part){performAction('install'+e.data.component,e.data.target||'');return;}if(e.data.type==='itlab-drop'&&['RAM','SSD','GPU'].includes(e.data.component)&&['repair','fault','experiment','exam'].includes(mode)&&!state.complete){performAction('install'+e.data.component,e.data.target||'мимо разъёма');}});
 window.ITLAB_APP={getState:()=>({...state}),getMode:()=>mode,changeMode,getTutorial:()=>({index:tour,seen:tourSeen,done:tourDone,total:T.length}),startTutorial:startTour};
 const embeddedCSS=`<style>html,body{height:100%;overflow:hidden}main{padding:0;max-width:none;height:100%}#title,#explanation,#status,.detail,footer,main>p{display:none!important}#stage{height:calc(100% - 60px);min-height:0;margin:0;border:0;border-radius:0;background:radial-gradient(ellipse at 50% 40%,#2b414d,#101b27 78%)}.actions{height:60px;padding:9px 14px;align-items:center;border-top:1px solid #2c414f;gap:7px}.actions:empty{display:none}button{font-size:11px;padding:8px 12px;border-radius:6px}#works{display:none}.tag{font-size:11px;background:#142a3ee8;border-color:#8daebc}body[data-exam=true] #toggleLabels,body[data-exam=true] #labels{display:none!important}body[data-assembly=true] :is(#explode,#toggleLabels,#labels){display:none!important}@media(max-width:600px){#stage{height:calc(100% - 96px)}.actions{height:96px}}</style>`;
 const rawViewer=new TextDecoder().decode(Uint8Array.from(atob(window.ITLAB_VIEWER),c=>c.charCodeAt(0)));
 networkLab.setImportMap(rawViewer.match(/<script type="importmap">[\s\S]*?<\/script>/)?.[0]);
 iframe.srcdoc=rawViewer.replace('</head>',embeddedCSS+'</head>');
 $('standaloneLink').addEventListener('click',e=>{e.preventDefault();const url=URL.createObjectURL(new Blob([rawViewer],{type:'text/html;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='IT-Lab-3D-computer.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 setTimeout(()=>{if(!ready){$('readyLabel').textContent='Проверь поддержку WebGL';feedback('3D не запустилось. Проверь поддержку WebGL в браузере.',false);}},15000);
 $('knowledgeSources').innerHTML=lessons.sources.map(([title,url])=>'<p><a target="_blank" rel="noreferrer" href="'+esc(url)+'">'+esc(title)+'</a></p>').join('');
 window.addEventListener('itlab-language-change',()=>{renderCatalog();renderMicroList();});
 mentorStatus();renderLesson();renderCatalog();renderJournal();renderDisplay();
})();
