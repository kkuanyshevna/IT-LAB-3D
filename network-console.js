(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('./network-topology.js'):root.ITLAB_TOPOLOGY);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.ITLAB_NET_CONSOLE=api;
})(typeof globalThis!=='undefined'?globalThis:this,N=>{
 'use strict';
 const create=()=>({mode:'user',port:null});
 const prefix={router:'R',switch:'SW',pc:'PC',server:'SRV'};
 const networkDevice=node=>node.type==='router'||node.type==='switch';
 function prompt(node,session){
  const name=prefix[node.type]+node.serial;
  if(!networkDevice(node)||session.mode==='user')return name+'>';
  if(session.mode==='interface')return name+'(config-if)#';
  if(session.mode==='config')return name+'(config)#';
  return name+'#';
 }
 const yes=(text='',changed=false)=>({ok:true,text,changed});
 const bad=text=>({ok:false,text});
 const unsupported=()=>bad('Команда или режим не поддерживаются. Введи ? для списка.');
 const optionalIP=ip=>ip==null?'':N.formatIP(ip);
 const ipText=ip=>optionalIP(ip)||'—';
 function hostCommand(state,node,words){
  const [command,argument]=words;
  if(command==='help'||command==='?')return yes('ipconfig /all\nipconfig /renew\nping 192.168.20.10\nnslookup itlab.test\ncls');
  if(command==='cls')return {...yes(),clear:true};
  if(command==='ipconfig'&&argument==='/renew'){
   const outcome=N.lease(state,node.id);
   return {...outcome,changed:outcome.ok};
  }
  if(command==='ipconfig'&&(!argument||argument==='/all')){
   const port=node.ports.eth0;
   return yes([
    'eth0 · '+N.portStatus(state,node,'eth0'),
    'IPv4 Address    '+ipText(port.ip),
    'Subnet Mask     '+(port.ip===null?'—':N.maskText(port.prefix)),
    'Default Gateway '+ipText(node.gateway),
    'DNS Server      '+ipText(node.dns),
    'DHCP            '+(port.method==='dhcp'?'enabled':'disabled')
   ].join('\n'));
  }
  if(command==='ping'&&argument&&words.length===2)return N.test(state,node.id,argument);
  if(command==='nslookup'&&argument&&words.length===2)return N.resolve(state,node.id,argument);
  return unsupported();
 }
 function deviceCommand(state,node,session,words){
  const command=words.join(' '),scoped=session.mode;
  if(command==='?'||command==='help'){
   const commands={
    user:'enable\nshow ip interface brief\nshow ip route',
    exec:'configure terminal\nshow ip interface brief\nshow ip route\ndisable',
    config:'interface g0/0\nip route 192.168.20.0 255.255.255.0 10.0.0.2\nexit\nend',
    interface:'ip address 192.168.10.1 255.255.255.0\nshutdown\nno shutdown\nexit\nend'
   };
   if(node.type==='switch')return yes({user:'enable\nshow interfaces status\nshow vlan brief',exec:'configure terminal\nshow vlan brief\ndisable',config:'interface fa0/1\nexit\nend',interface:'switchport mode access\nswitchport access vlan 10\nswitchport mode trunk\nswitchport trunk allowed vlan 10,20\nshutdown\nno shutdown\nexit\nend'}[scoped]);
   return yes(commands[scoped]);
  }
  if(command==='clear'||command==='cls')return {...yes(),clear:true};
  if(command==='enable'&&scoped==='user'){session.mode='exec';return yes();}
  if(command==='disable'&&scoped==='exec'){session.mode='user';return yes();}
  if((command==='configure terminal'||command==='conf t')&&scoped==='exec'){session.mode='config';return yes();}
  if(command==='end'&&(scoped==='config'||scoped==='interface')){session.mode='exec';session.port=null;return yes();}
  if(command==='exit'&&scoped!=='user'){
   session.mode={interface:'config',config:'exec',exec:'user'}[scoped];session.port=null;return yes();
  }
  const show=command.replace(/^do /,'');
  if(show==='show ip interface brief'||show==='show interfaces status'){
   const rows=Object.entries(node.ports).map(([id,port])=>id.padEnd(11)+ipText(port.ip).padEnd(17)+N.portStatus(state,node,id));
   return yes(['Interface  IPv4             Status',...rows].join('\n'));
  }
  if(show==='show ip route'&&node.type==='router'){
   const local=Object.entries(node.ports).filter(([id,port])=>port.ip!==null&&N.portStatus(state,node,id)==='up')
    .map(([id,port])=>'C  '+N.formatIP(N.network(port.ip,port.prefix))+'/'+port.prefix+' · '+id);
   const routes=node.routes.map(route=>'S  '+N.formatIP(route.subnet)+'/'+route.prefix+' via '+N.formatIP(route.via));
   return yes(['C: Connected   S: Static',...local,...routes].join('\n'));
  }
  if(show==='show vlan brief'&&node.type==='switch'){
   const ports=Object.entries(node.ports).map(([name,config])=>name.padEnd(10)+config.mode.padEnd(9)+(config.mode==='trunk'?config.allowed.join(','):config.vlan));
   return yes(['Interface Mode     VLAN',...ports].join('\n'));
  }
  if(scoped==='config'&&words[0]==='interface'&&words.length===2){
   const requested=words[1].replace(/^gigabitethernet/,'g').replace(/^fastethernet/,'fa');
   const port=Object.keys(node.ports).find(id=>id.toLowerCase()===requested);
   if(!port)return bad('Этот интерфейс отсутствует в модели.');
   session.mode='interface';session.port=port;return yes();
  }
  if(scoped==='interface'&&(command==='shutdown'||command==='no shutdown')){
   const outcome=N.setPort(node,session.port,command==='no shutdown');
   return {...outcome,changed:outcome.ok};
  }
  if(scoped==='interface'&&node.type==='switch'&&words[0]==='switchport'){
   const settings=words[1]==='mode'&&words.length===3?{mode:words[2]}:
    words[1]==='access'&&words[2]==='vlan'&&words.length===4?{vlan:words[3]}:
    words[1]==='trunk'&&words[2]==='allowed'&&words[3]==='vlan'&&words.length>=5?{allowed:words.slice(4).join('')}:null;
   if(!settings)return unsupported();
   const outcome=N.configure(node,session.port,settings);
   return {...outcome,changed:outcome.ok};
  }
  if(scoped==='interface'&&node.type==='router'&&words[0]==='ip'&&words[1]==='address'&&words.length===4){
   const pool=node.ports[session.port].pool;
   const outcome=N.configure(node,session.port,{
    ip:words[2],prefix:words[3],dhcp:node.ports[session.port].dhcp,
    first:optionalIP(pool?.first),last:optionalIP(pool?.last),dns:optionalIP(pool?.dns)
   });
   return {...outcome,changed:outcome.ok};
  }
  if(scoped==='config'&&node.type==='router'&&words[0]==='ip'&&words[1]==='route'&&words.length===5){
   const outcome=N.addRoute(node,{destination:words[2],prefix:words[3],via:words[4]});
   return {...outcome,changed:outcome.ok};
  }
  return unsupported();
 }
 function run(state,node,session,command){
  const words=command.trim().toLowerCase().split(/\s+/);
  return networkDevice(node)?deviceCommand(state,node,session,words):hostCommand(state,node,words);
 }
 return {create,prompt,run};
});
