(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('./network-topology.js'):root.ITLAB_TOPOLOGY);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.ITLAB_NET_WORKSPACE=api;
})(typeof globalThis!=='undefined'?globalThis:this,N=>{
 'use strict';
 function encode(state){
  return JSON.stringify({format:'itlab-network',version:1,nodes:state.nodes,links:state.links},null,2);
 }
 function requireValid(condition){if(!condition)throw new Error('Invalid network workspace');}
 const ipv4=value=>{
  requireValid(value===null||Number.isInteger(value)&&value>=0&&value<=0xFFFFFFFF);
  return value===null?'':N.formatIP(value);
 };
 function decode(text){
  requireValid(typeof text==='string'&&text.length<=262144);
  const raw=JSON.parse(text);
  requireValid(raw?.format==='itlab-network'&&raw.version===1&&Array.isArray(raw.nodes)&&raw.nodes.length<=24&&Array.isArray(raw.links)&&raw.links.length<=60);
  const state=N.create();
  const ids=new Map(),names=new Set();
  for(const saved of raw.nodes){
   requireValid(saved&&Object.hasOwn(N.types,saved.type)&&typeof saved.id==='string'&&/^n[1-9]\d{0,5}$/.test(saved.id)&&!ids.has(saved.id));
   requireValid(Number.isInteger(saved.serial)&&saved.serial>0&&saved.serial<=999999&&[saved.x,saved.y].every(value=>Number.isFinite(value)&&value>=0&&value<=100));
   const name=saved.type+saved.serial;
   requireValid(!names.has(name));names.add(name);
   const node=N.add(state,saved.type,saved.x,saved.y);
   node.id=saved.id;node.serial=saved.serial;ids.set(node.id,node);
   requireValid(saved.ports&&Object.keys(saved.ports).length===Object.keys(node.ports).length);
   for(const port of Object.keys(node.ports)){
    const config=saved.ports[port];
    requireValid(config&&typeof config.enabled==='boolean'&&typeof config.dhcp==='boolean'&&['manual','dhcp'].includes(config.method));
    const pool=config.pool;
    requireValid(Array.isArray(config.allowed)&&config.allowed.length<=100);
    const result=N.configure(node,port,{
     enabled:config.enabled,ip:ipv4(config.ip),prefix:config.prefix,gateway:ipv4(saved.gateway),
     dns:ipv4(node.type==='router'?pool?.dns??null:saved.dns),dhcp:config.dhcp,first:ipv4(pool?.first??null),last:ipv4(pool?.last??null),
     mode:config.mode,vlan:config.vlan,allowed:config.allowed.join(',')
    });
    requireValid(result.ok);
    node.ports[port].method=config.method;
   }
   requireValid(Array.isArray(saved.routes)&&Array.isArray(saved.records));
   for(const route of saved.routes)requireValid(route&&N.addRoute(node,{destination:ipv4(route.subnet),prefix:route.prefix,via:ipv4(route.via)}).ok);
   for(const record of saved.records)requireValid(record&&typeof record.name==='string'&&N.dnsRecord(node,{name:record.name,ip:ipv4(record.ip)}).ok);
   if(node.type==='server'){
    requireValid(typeof saved.http==='boolean'&&typeof saved.dnsActive==='boolean');
    node.http=saved.http;node.dnsActive=saved.dnsActive;
   }
  }
  state.sequence=Math.max(0,...state.nodes.map(node=>Number(node.id.slice(1))));
  state.serial={};
  for(const node of state.nodes)state.serial[node.type]=Math.max(state.serial[node.type]||0,node.serial);
  for(const edge of raw.links){
   requireValid(edge?.a&&edge?.b&&ids.has(edge.a.node)&&ids.has(edge.b.node)&&typeof edge.a.port==='string'&&typeof edge.b.port==='string');
   requireValid(Object.hasOwn(ids.get(edge.a.node).ports,edge.a.port)&&Object.hasOwn(ids.get(edge.b.node).ports,edge.b.port));
   requireValid(N.connect(state,edge.a.node,edge.b.node,edge.a.port,edge.b.port).ok);
  }
  return state;
 }
 const exercises={
  dns:{title:'Сайт не открывается по имени',brief:'С ПК 1 проверь HTTP по адресу itlab.test. Найди причину и повтори проверку.',
   service:'http',destination:'itlab.test',breakNetwork:({server})=>{server.records=[];},
   repaired:({server})=>server.dnsActive&&server.records.some(item=>item.name==='itlab.test'&&item.ip===server.ports.eth0.ip),
   answer:'На DNS-сервере отсутствовала запись A для itlab.test. После восстановления записи браузер смог найти IP сервера.'},
  gateway:{title:'Ответ сервера не возвращается',brief:'Отправь Ping с ПК 1 на 192.168.20.10. Исправь сеть и добейся ответа.',
   service:'ping',destination:'192.168.20.10',breakNetwork:({server})=>{server.gateway=null;},
   repaired:({server,router})=>server.gateway===router.ports['G0/1'].ip,
   answer:'У сервера не было шлюза по умолчанию. Запрос доходил до сервера, но серверу некуда было отправить ответ в другую подсеть.'},
  vlan:{title:'ПК не видит шлюз',brief:'Проверь Ping с ПК 1 на 192.168.20.10 и восстанови связь с сервером.',
   service:'ping',destination:'192.168.20.10',breakNetwork:({sw})=>{sw.ports['Fa0/2'].vlan=20;},
   repaired:({sw})=>sw.ports['Fa0/2'].mode==='access'&&sw.ports['Fa0/2'].vlan===sw.ports['Fa0/1'].vlan,
   answer:'Порт ПК и порт к роутеру находились в разных VLAN. Совпадающая VLAN на этих access-портах восстановила путь к шлюзу.'}
 };
 const roles=state=>({router:N.getNode(state,'n1'),sw:N.getNode(state,'n2'),pc:N.getNode(state,'n3'),server:N.getNode(state,'n4')});
 function practice(id){
  if(!Object.hasOwn(exercises,id))return null;
  const state=N.example();
  exercises[id].breakNetwork(roles(state));
  return {id,state,observed:false,complete:false};
 }
 function assess(attempt,values,result){
  const spec=exercises[attempt.id];
  if(values.source!=='n3'||values.service!==spec.service||values.destination.trim().toLowerCase()!==spec.destination)return;
  if(!result.ok){attempt.observed=true;return;}
  const nodes=roles(attempt.state);
  if(attempt.observed&&Object.values(nodes).every(Boolean)&&spec.repaired(nodes))attempt.complete=true;
 }
 return {encode,decode,exercises,practice,assess};
});
