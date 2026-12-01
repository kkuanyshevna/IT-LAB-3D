(function(root,factory){
 const topology=factory();
 if(typeof module==='object'&&module.exports)module.exports=topology;
 else root.ITLAB_TOPOLOGY=topology;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 'use strict';
 const types={
  router:{name:'Роутер',ports:['G0/0','G0/1','G0/2']},
  switch:{name:'Коммутатор',ports:['Fa0/1','Fa0/2','Fa0/3','Fa0/4','Fa0/5']},
  pc:{name:'ПК',ports:['eth0']},
  server:{name:'Сервер',ports:['eth0']}
 };
 const isHost=node=>node.type==='pc'||node.type==='server';
 const mask=prefix=>prefix===0?0:(0xFFFFFFFF<<(32-prefix))>>>0;
 const maskText=prefix=>formatIP(mask(prefix));
 const network=(ip,prefix)=>(ip&mask(prefix))>>>0;
 function parseIP(text){
  if(typeof text!=='string'||!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(text))return null;
  const octets=text.split('.').map(Number);
  return octets.every(value=>value<=255)?octets.reduce((address,value)=>address*256+value,0):null;
 }
 function formatIP(number){return [24,16,8,0].map(shift=>(number>>>shift)&255).join('.');}
 function parsePrefix(text,min=1,max=30){
  const value=String(text).trim();
  if(/^\d{1,2}$/.test(value)){
   const prefix=Number(value);
   return prefix>=min&&prefix<=max?prefix:null;
  }
  const binary=parseIP(value);
  if(binary===null)return null;
  for(let prefix=min;prefix<=max;prefix++)if(binary===mask(prefix))return prefix;
  return null;
 }
 const sameSubnet=(a,b,prefix)=>network(a,prefix)===network(b,prefix);
 function usable(ip,prefix){
  if(ip===null||ip===0||ip>=0xE0000000)return false;
  const first=network(ip,prefix);
  return ip>first&&ip<first+2**(32-prefix)-1;
 }
 const create=()=>({nodes:[],links:[],sequence:0,linkSequence:0,serial:{},log:[]});
 function add(state,type,x,y){
  if(!Object.hasOwn(types,type)||state.nodes.length>=24)return null;
  const serial=(state.serial[type]||0)+1;
  state.serial[type]=serial;
  const node={
   id:'n'+(++state.sequence),type,serial,x,y,gateway:null,dns:null,http:false,dnsActive:false,records:[],routes:[],
   ports:Object.fromEntries(types[type].ports.map(id=>[id,{ip:null,prefix:24,enabled:true,dhcp:false,pool:null,method:'manual',mode:'access',vlan:1,allowed:[1]}]))
  };
  state.nodes.push(node);
  return node;
 }
 const getNode=(state,id)=>state.nodes.find(node=>node.id===id);
 const hasLink=(state,id,port)=>state.links.find(link=>[link.a,link.b].some(end=>end.node===id&&end.port===port));
 const linkUp=(state,link)=>[link.a,link.b].every(end=>getNode(state,end.node)?.ports[end.port]?.enabled);
 function portStatus(state,device,port){
  if(!device.ports[port]?.enabled)return 'administratively down';
  const link=hasLink(state,device.id,port);
  return link&&linkUp(state,link)?'up':'down';
 }
 const freePorts=(state,id)=>Object.keys(getNode(state,id)?.ports||{}).filter(port=>!state.links.some(link=>[link.a,link.b].some(end=>end.node===id&&end.port===port)));
 function connect(state,a,b,sourcePort,targetPort){
  if(a===b)return {ok:false,text:'Выбери два разных устройства.'};
  const from=freePorts(state,a),to=freePorts(state,b);
  const ap=sourcePort||from[0],bp=targetPort||to[0];
  if(!from.includes(ap)||!to.includes(bp))return {ok:false,text:'У одного из устройств нет свободного порта.'};
  const link={id:'l'+(++state.linkSequence),a:{node:a,port:ap},b:{node:b,port:bp}};
  state.links.push(link);
  return {ok:true,text:'Кабель подключён.',link};
 }
 function remove(state,id){
  state.nodes=state.nodes.filter(node=>node.id!==id);
  state.links=state.links.filter(link=>link.a.node!==id&&link.b.node!==id);
 }
 function configure(device,port,input){
  if(!device?.ports[port])return {ok:false,text:'Выбери доступный интерфейс.'};
  const settings=device.ports[port];
  const enabled=input.enabled===undefined?settings.enabled:Boolean(input.enabled);
  if(device.type==='switch'){
   const mode=input.mode??settings.mode;
   const vlan=Number(input.vlan??settings.vlan);
   const allowed=input.allowed===undefined?settings.allowed:String(input.allowed).split(',').map(value=>Number(value.trim()));
   const valid=value=>Number.isInteger(value)&&value>=1&&value<=4094;
   if(!['access','trunk'].includes(mode)||!valid(vlan)||!allowed.length||allowed.length>100||!allowed.every(valid))
    return {ok:false,text:'VLAN должен быть числом от 1 до 4094. Для trunk перечисли номера через запятую.'};
   Object.assign(settings,{enabled,mode,vlan,allowed:[...new Set(allowed)]});
   return {ok:true,text:'Настройки сохранены.'};
  }
  const ipText=(input.ip||'').trim(),gatewayText=(input.gateway||'').trim(),dnsText=(input.dns||'').trim();
  const prefix=parsePrefix(input.prefix);
  const ip=parseIP(ipText),gateway=parseIP(gatewayText),dns=parseIP(dnsText);
  if(prefix===null)return {ok:false,text:'Введи маску IPv4 или длину префикса от 1 до 30.'};
  if(ipText&&!usable(ip,prefix))return {ok:false,text:'Введи допустимый IPv4-адрес узла для этой подсети.'};
  if(isHost(device)&&gatewayText&&(ip===null||!usable(gateway,prefix)||gateway===ip||!sameSubnet(ip,gateway,prefix)))
   return {ok:false,text:'Шлюз должен быть адресом другого узла в той же подсети.'};
  if(dnsText&&(dns===null||dns===0||dns>=0xE0000000))return {ok:false,text:'Введи допустимый IPv4-адрес DNS-сервера.'};
  if(device.type==='router'&&input.dhcp&&ip===null)return {ok:false,text:'Для DHCP задай IPv4-адрес интерфейса роутера.'};
  const dhcp=device.type==='router'&&ip!==null&&Boolean(input.dhcp);
  let pool=null;
  if(dhcp){
   const firstText=(input.first||'').trim(),lastText=(input.last||'').trim();
   const first=parseIP(firstText),last=parseIP(lastText);
   if(firstText||lastText){
    const valid=value=>usable(value,prefix)&&sameSubnet(ip,value,prefix);
    if(!valid(first)||!valid(last)||first>last)
     return {ok:false,text:'Границы диапазона DHCP должны быть допустимыми адресами этой подсети.'};
   }
   pool={first,last,dns};
  }
  Object.assign(settings,{ip,prefix,enabled,dhcp,pool,method:'manual'});
  if(isHost(device))Object.assign(device,{gateway,dns});
  if(device.type==='server'&&input.http!==undefined)device.http=Boolean(input.http);
  return {ok:true,text:'Настройки сохранены.'};
 }
 function setPort(device,port,enabled){
  if(!device?.ports[port])return {ok:false,text:'Выбери доступный интерфейс.'};
  device.ports[port].enabled=enabled;
  return {ok:true,text:enabled?'Интерфейс включён.':'Интерфейс выключен.'};
 }
 function hostname(text){
  const name=text.trim().toLowerCase().replace(/\.$/,'');
  return name.length<=253&&name.includes('.')&&/[a-z]/.test(name)&&name.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))?name:null;
 }
 function dnsRecord(node,input){
  const name=hostname(input.name),ip=parseIP(input.ip.trim());
  if(node?.type!=='server'||!name||ip===null||ip===0||ip>=0xE0000000)
   return {ok:false,text:'Укажи доменное имя и IPv4-адрес для записи A.'};
  node.records=node.records.filter(item=>item.name!==name);
  node.records.push({name,ip});
  return {ok:true,text:'Запись DNS сохранена.'};
 }
 function addRoute(device,input){
  if(device?.type!=='router')return {ok:false,text:'Выбери роутер.'};
  const prefix=parsePrefix(input.prefix,0,32);
  const destination=parseIP(input.destination.trim()),via=parseIP(input.via.trim());
  if(prefix===null||destination===null||via===null||via===0)return {ok:false,text:'Проверь сеть назначения, префикс и адрес следующего роутера.'};
  const subnet=network(destination,prefix);
  const route={subnet,prefix,via};
  device.routes=device.routes.filter(item=>item.subnet!==subnet||item.prefix!==prefix);
  device.routes.push(route);
  return {ok:true,text:'Маршрут сохранён.'};
 }
 function entries(state){
  return state.nodes.filter(node=>node.type!=='switch').flatMap(node=>Object.keys(node.ports).map(port=>endpoint(node,port)));
 }
 const endpoint=(node,port)=>({node,port,...node.ports[port]});
 function segment(state,start){
  const queue=[{node:start.node.id,port:start.port,path:[],vlan:null}],seen=new Set(),peers=[];
  for(const here of queue){
   const key=here.node+'@'+here.port+'@'+here.vlan;
   if(seen.has(key))continue;
   seen.add(key);
   const link=hasLink(state,here.node,here.port);
   if(!link||!linkUp(state,link))continue;
   const local=getNode(state,here.node);
   const output=local.ports[here.port];
   if(local.type==='switch'&&(output.mode==='trunk'?!output.allowed.includes(here.vlan):output.vlan!==here.vlan))continue;
   const tag=local.type==='switch'&&output.mode==='trunk'?here.vlan:null;
   const far=link.a.node===here.node?link.b:link.a;
   const node=getNode(state,far.node);
   const input=node.ports[far.port];
   const path=[...here.path,link.id];
   if(node.type==='switch'){
    if(input.mode==='trunk'?tag===null||!input.allowed.includes(tag):tag!==null)continue;
    const vlan=input.mode==='trunk'?tag:input.vlan;
    const arrival=node.id+':'+far.port+':'+vlan;
    if(seen.has(arrival))continue;
    seen.add(arrival);
    for(const port of Object.keys(node.ports))if(port!==far.port)queue.push({node:node.id,port,path,vlan});
   }else if(tag===null&&node.id!==start.node.id)peers.push({...endpoint(node,far.port),path});
  }
  return peers;
 }
 function lease(state,id){
  const node=getNode(state,id);
  if(!node||!isHost(node))return {ok:false,text:'DHCP доступен для ПК и сервера.'};
  const peers=segment(state,endpoint(node,'eth0'));
  const offer=peers.find(peer=>peer.node.type==='router'&&peer.ip!==null&&peer.dhcp);
  if(!offer)return {ok:false,text:'Нет ответа DHCP. Проверь кабель и DHCP на интерфейсе роутера.'};
  const low=network(offer.ip,offer.prefix),limit=low+2**(32-offer.prefix)-2;
  const used=new Set(peers.filter(peer=>peer.ip!==null).map(peer=>peer.ip));
  const first=offer.pool?.first,last=offer.pool?.last??limit;
  const start=first??(last-low>=100?low+100:low+1);
  let ip=start;
  while(ip<=last&&used.has(ip))ip++;
  if(ip>last){
   if(first!==null&&first!==undefined)return {ok:false,text:'В этой подсети нет свободных адресов DHCP.'};
   ip=low+1;
   while(ip<start&&used.has(ip))ip++;
   if(ip===start)return {ok:false,text:'В этой подсети нет свободных адресов DHCP.'};
  }
  Object.assign(node.ports.eth0,{ip,prefix:offer.prefix,method:'dhcp'});
  node.gateway=offer.ip;
  node.dns=offer.pool?.dns??null;
  return {ok:true,text:'Адрес получен по DHCP.',path:offer.path};
 }
 function trace(state,start,destination,phase){
  const seen=new Set(),path=[],events=[];
  const stop=(node,text)=>({ok:false,text,path,events:[...events,{kind:'error',phase,node:node.id,text}]});
  let current=start;
  while(current){
   const node=current.node;
   if(seen.has(node.id))return stop(node,'Обнаружена петля маршрутизации.');
   seen.add(node.id);
   if(Object.values(node.ports).some(item=>item.enabled&&item.ip===destination))
    return {ok:true,path,events:[...events,{kind:'arrival',phase,node:node.id,text:'Пакет доставлен.'}]};
   const local=Object.keys(node.ports).map(port=>endpoint(node,port)).filter(item=>item.enabled&&item.ip!==null).sort((a,b)=>b.prefix-a.prefix);
   let target=destination;
   let output=local.find(item=>sameSubnet(item.ip,destination,item.prefix));
   const route=node.type==='router'?node.routes.filter(item=>network(destination,item.prefix)===item.subnet).sort((a,b)=>b.prefix-a.prefix)[0]:null;
   if(!output||route&&route.prefix>output.prefix){
    target=isHost(node)?node.gateway:route?.via;
    if(target===null||target===undefined)return stop(node,isHost(node)?'Для другой подсети нужен шлюз.':'Роутер не знает маршрут к этой подсети.');
    output=local.find(item=>sameSubnet(item.ip,target,item.prefix));
   }
   if(!output)return stop(node,'Следующий шлюз недоступен через настроенные интерфейсы.');
   events.push({kind:'decision',phase,node:node.id,port:output.port,address:formatIP(target),
    text:target===destination?'Ищет получателя в подключённой подсети.':isHost(node)?'Ищет шлюз для другой подсети.':'Выбирает следующий переход по таблице маршрутов.'});
   const peer=segment(state,output).find(item=>item.ip===target);
   if(!peer){
    const first=hasLink(state,node.id,output.port);
    if(first&&linkUp(state,first)){
     path.push(first.id);
     events.push({kind:'link',phase,link:first.id,from:node.id,to:first.a.node===node.id?first.b.node:first.a.node,text:'ARP-запрос уходит в локальный сегмент.'});
    }
    return stop(node,'Узел следующего перехода не отвечает. Проверь кабель, порт и адрес.');
   }
   let from=node.id;
   for(const id of peer.path){
    const link=state.links.find(item=>item.id===id);
    const to=link.a.node===from?link.b.node:link.a.node;
    events.push({kind:'link',phase,link:id,from,to,text:'Пакет проходит по кабелю.'});
    from=to;
   }
   path.push(...peer.path);
   current=peer;
  }
 }
 function readyHost(state,sourceId){
  const source=getNode(state,sourceId);
  return source&&isHost(source)&&source.ports.eth0.enabled&&source.ports.eth0.ip!==null?source:null;
 }
 function resolve(state,sourceId,address){
  const source=readyHost(state,sourceId);
  if(!source)return {ok:false,text:'Выбери ПК или сервер с настроенным IPv4.',path:[]};
  const name=hostname(address);
  if(!name)return {ok:false,text:'Введи корректное доменное имя.',path:[]};
  if(source.dns===null)return {ok:false,text:'У отправителя не задан DNS-сервер.',path:[]};
  const resolver=test(state,sourceId,formatIP(source.dns),'dns');
  if(!resolver.ok)return resolver;
  const record=resolver.target.node.records.find(item=>item.name===name);
  if(!record)return {ok:false,text:'На DNS-сервере нет записи для этого имени.',path:resolver.path,events:resolver.events};
  return {ok:true,text:'DNS · '+name+' → '+formatIP(record.ip),path:resolver.path,ip:record.ip,events:resolver.events};
 }
 function test(state,sourceId,address,service='ping'){
  const source=readyHost(state,sourceId);
  if(!source)return {ok:false,text:'Выбери ПК или сервер с настроенным IPv4.',path:[]};
  let destination=parseIP(address.trim());
  let resolved=null;
  if(destination===null){
   if(service==='dns'||!hostname(address))return {ok:false,text:'Введи IPv4-адрес или доменное имя назначения.',path:[]};
   resolved=resolve(state,sourceId,address);
   if(!resolved.ok)return resolved;
   destination=resolved.ip;
  }
  const candidates=entries(state).filter(item=>item.ip===destination);
  if(candidates.length!==1)return {ok:false,text:candidates.length?'На схеме повторяется адрес назначения.':'Этот IPv4-адрес не назначен ни одному устройству.',path:[]};
  const target=candidates[0];
  if(!target.enabled)return {ok:false,text:'Интерфейс назначения отключён.',path:[]};
  const from=endpoint(source,'eth0');
  if(entries(state).filter(item=>item.ip===from.ip).length!==1)return {ok:false,text:'На схеме повторяется адрес отправителя.',path:[]};
  const forward=trace(state,from,destination,service==='dns'?'dns':'request');
  const events=[...(resolved?.events||[]),...forward.events];
  if(!forward.ok)return {...forward,events};
  if(service==='http'&&(target.node.type!=='server'||!target.node.http))
   return {ok:false,text:'Сеть доступна, но HTTP на этом адресе не включён.',path:forward.path,events};
  if(service==='dns'&&(target.node.type!=='server'||!target.node.dnsActive))
   return {ok:false,text:'Указанный узел доступен, но служба DNS выключена.',path:forward.path,events};
  const reverse=trace(state,target,from.ip,service==='dns'?'dns':'reply');
  events.push(...reverse.events);
  if(!reverse.ok)return {ok:false,text:'Пакет дошёл, но ответ не вернулся. Проверь обратный маршрут или шлюз.',path:forward.path,events};
  const success=service==='http'?'HTTP 200 OK · Сервер ответил.':'Ping успешен · Ответ получен.';
  return {ok:true,text:success,path:forward.path,target,resolved,events};
 }
 function example(){
  const state=create();
  const router=add(state,'router',49,27),sw=add(state,'switch',29,54);
  const pc=add(state,'pc',20,78),server=add(state,'server',76,59);
  connect(state,router.id,sw.id,'G0/0');
  connect(state,sw.id,pc.id);
  connect(state,router.id,server.id,'G0/1');
  configure(router,'G0/0',{ip:'192.168.10.1',prefix:24,dhcp:true,dns:'192.168.20.10',first:'192.168.10.100',last:'192.168.10.199'});
  configure(router,'G0/1',{ip:'192.168.20.1',prefix:24});
  configure(server,'eth0',{ip:'192.168.20.10',prefix:24,gateway:'192.168.20.1',http:true});
  server.dnsActive=true;
  dnsRecord(server,{name:'itlab.test',ip:'192.168.20.10'});
  lease(state,pc.id);
  return state;
 }
 return {types,create,add,remove,getNode,freePorts,connect,linkUp,portStatus,configure,setPort,addRoute,dnsRecord,resolve,lease,test,example,formatIP,maskText,network};
});
