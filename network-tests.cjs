'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const N=require('./network-topology.js');
const C=require('./network-console.js');
const W=require('./network-workspace.js');
const add=(s,type)=>N.add(s,type,50,50);
const cable=(s,a,b,ap,bp)=>{
 const result=N.connect(s,a.id,b.id,ap,bp);
 assert.equal(result.ok,true,result.text);
 return result.link;
};
const ip=(node,port,address,gateway='',extra={})=>{
 const result=N.configure(node,port,{ip:address,prefix:'255.255.255.0',gateway,...extra});
 assert.equal(result.ok,true,result.text);
};

test('DHCP leases use the attached switch segment and reject occupied Ethernet ports',()=>{
 const s=N.create(),router=add(s,'router'),sw=add(s,'switch'),pc=add(s,'pc'),server=add(s,'server');
 ip(router,'G0/0','192.168.4.1','',{dhcp:true});
 assert.equal(N.lease(s,pc.id).ok,false);
 cable(s,router,sw);cable(s,sw,pc);cable(s,sw,server);
 assert.equal(N.connect(s,pc.id,router.id).ok,false);
 assert.equal(N.lease(s,pc.id).ok,true);
 assert.equal(N.lease(s,server.id).ok,true);
 assert.equal(N.formatIP(pc.ports.eth0.ip),'192.168.4.100');
 assert.equal(N.formatIP(server.ports.eth0.ip),'192.168.4.101');
 assert.equal(N.formatIP(pc.gateway),'192.168.4.1');
});

test('Ping traverses the router and HTTP separately checks the application service',()=>{
 const s=N.example(),pc=s.nodes.find(node=>node.type==='pc'),server=s.nodes.find(node=>node.type==='server');
 const response=N.test(s,pc.id,'192.168.20.10','http');
 assert.equal(response.ok,true,response.text);
 assert.equal(response.path.length,3);
 server.http=false;
 assert.equal(N.test(s,pc.id,'192.168.20.10').ok,true);
 assert.match(N.test(s,pc.id,'192.168.20.10','http').text,/HTTP.*не включён/);
 N.remove(s,s.nodes.find(node=>node.type==='switch').id);
 assert.equal(N.test(s,pc.id,'192.168.20.10').ok,false);
});

test('two routers need routes in both directions for a cross-subnet reply',()=>{
 const s=N.create(),pc=add(s,'pc'),a=add(s,'router'),b=add(s,'router'),server=add(s,'server');
 cable(s,pc,a);cable(s,a,b);cable(s,b,server);
 ip(pc,'eth0','192.168.1.2','192.168.1.1');
 ip(a,'G0/0','192.168.1.1');ip(a,'G0/1','10.0.0.1');
 ip(b,'G0/0','10.0.0.2');ip(b,'G0/1','192.168.2.1');
 ip(server,'eth0','192.168.2.2','192.168.2.1');
 assert.match(N.test(s,pc.id,'192.168.2.2').text,/Роутер не знает/);
 assert.ok(N.addRoute(a,{destination:'192.168.2.0',prefix:24,via:'10.0.0.2'}).ok);
 assert.match(N.test(s,pc.id,'192.168.2.2').text,/ответ не вернулся/);
 assert.ok(N.addRoute(b,{destination:'192.168.1.0',prefix:24,via:'10.0.0.1'}).ok);
 assert.equal(N.test(s,pc.id,'192.168.2.2').ok,true);
});

test('bad masks and wrong gateways leave the previous address untouched',()=>{
 const s=N.create(),pc=add(s,'pc');
 ip(pc,'eth0','192.168.3.8','192.168.3.1');
 assert.equal(N.configure(pc,'eth0',{ip:'192.168.3.7',prefix:'255.0.255.0'}).ok,false);
 assert.equal(N.configure(pc,'eth0',{ip:'192.168.3.7',prefix:'24',gateway:'10.0.0.1'}).ok,false);
 assert.equal(N.formatIP(pc.ports.eth0.ip),'192.168.3.8');
});

test('DHCP honors a configured pool, supplies DNS and stops when all addresses are used',()=>{
 const s=N.create(),router=add(s,'router'),sw=add(s,'switch'),first=add(s,'pc'),second=add(s,'pc');
 cable(s,router,sw);cable(s,sw,first);cable(s,sw,second);
 ip(router,'G0/0','192.168.1.1','',{dhcp:true,first:'192.168.1.40',last:'192.168.1.40',dns:'192.168.2.10'});
 assert.ok(N.lease(s,first.id).ok);
 assert.equal(N.formatIP(first.ports.eth0.ip),'192.168.1.40');
 assert.equal(N.formatIP(first.dns),'192.168.2.10');
 assert.match(N.lease(s,second.id).text,/нет свободных/);
});

test('DNS resolution and HTTP by name depend on the DNS service and usable routes',()=>{
 const s=N.example(),pc=s.nodes.find(node=>node.type==='pc'),server=s.nodes.find(node=>node.type==='server');
 const answer=N.test(s,pc.id,'ITLAB.TEST.','http');
 assert.ok(answer.ok,answer.text);
 assert.equal(answer.resolved.ip,server.ports.eth0.ip);
 assert.match(N.resolve(s,pc.id,'missing.test').text,/нет записи/);
 server.dnsActive=false;
 assert.match(N.test(s,pc.id,'itlab.test','http').text,/служба DNS выключена/);
 assert.ok(N.test(s,pc.id,'192.168.20.10','http').ok);
});

test('router console configures the same interface and link that the topology uses',()=>{
 const s=N.example(),router=s.nodes.find(node=>node.type==='router'),pc=s.nodes.find(node=>node.type==='pc'),session=C.create();
 const run=command=>C.run(s,router,session,command);
 assert.equal(run('shutdown').ok,false);
 for(const command of ['enable','conf t','interface GigabitEthernet0/1','shutdown'])assert.ok(run(command).ok);
 assert.equal(N.portStatus(s,router,'G0/1'),'administratively down');
 assert.equal(N.test(s,pc.id,'192.168.20.10').ok,false);
 assert.ok(run('ip address 192.168.20.2 255.255.255.0').ok);
 assert.equal(N.formatIP(router.ports['G0/1'].ip),'192.168.20.2');
 assert.ok(run('ip address 192.168.20.1 255.255.255.0').ok);
 assert.ok(run('no shutdown').ok);
 assert.ok(run('end').ok);
 assert.match(run('show ip interface brief').text,/G0\/1\s+192\.168\.20\.1\s+up/);
 assert.ok(N.test(s,pc.id,'192.168.20.10').ok);
});

test('host console reads the leased parameters and uses the same DNS and ping checks',()=>{
 const s=N.example(),pc=s.nodes.find(node=>node.type==='pc'),session=C.create();
 const config=C.run(s,pc,session,'ipconfig /all');
 assert.match(config.text,/DNS Server\s+192\.168\.20\.10/);
 assert.match(config.text,/Subnet Mask\s+255\.255\.255\.0/);
 assert.ok(C.run(s,pc,session,'nslookup itlab.test').ok);
 assert.ok(C.run(s,pc,session,'ping itlab.test').ok);
});

test('access VLANs isolate hosts and matching trunks carry only allowed tags',()=>{
 const s=N.create(),a=add(s,'switch'),b=add(s,'switch'),pc=add(s,'pc'),server=add(s,'server');
 cable(s,pc,a);cable(s,a,b,'Fa0/2','Fa0/2');cable(s,b,server,'Fa0/1');
 ip(pc,'eth0','10.0.0.10');ip(server,'eth0','10.0.0.20');
 const check=()=>N.test(s,pc.id,'10.0.0.20');
 assert.ok(check().ok);
 assert.ok(N.configure(a,'Fa0/1',{vlan:10}).ok);
 assert.equal(check().ok,false);
 assert.ok(N.configure(b,'Fa0/1',{vlan:10}).ok);
 assert.ok(N.configure(a,'Fa0/2',{mode:'trunk',allowed:'10,20'}).ok);
 assert.ok(N.configure(b,'Fa0/2',{mode:'trunk',allowed:'20'}).ok);
 assert.equal(check().ok,false);
 const cli=C.create();
 for(const command of ['enable','conf t','interface Fa0/2','switchport trunk allowed vlan 10,20'])assert.ok(C.run(s,b,cli,command).ok);
 assert.ok(check().ok);
 assert.match(C.run(s,b,cli,'show vlan brief').text,/Fa0\/2\s+trunk\s+10,20/);
});

test('packet trace describes decisions and follows actual cable direction for DNS and replies',()=>{
 const s=N.example(),pc=s.nodes[2],server=s.nodes[3];
 const report=N.test(s,pc.id,'itlab.test','http');
 assert.ok(report.ok);
 assert.ok(report.events.some(event=>event.phase==='dns'&&event.kind==='link'));
 const outgoing=report.events.filter(event=>event.phase==='request'&&event.kind==='link');
 const incoming=report.events.filter(event=>event.phase==='reply'&&event.kind==='link');
 assert.equal(outgoing[0].from,pc.id);
 assert.equal(incoming[0].from,server.id);
 server.gateway=null;
 const failure=N.test(s,pc.id,'192.168.20.10');
 assert.equal(failure.events.at(-1).kind,'error');
 assert.equal(failure.events.at(-1).phase,'reply');
 assert.equal(failure.events.at(-1).node,server.id);
});

test('workspace round trips devices, positions, VLANs, leases, routes, services and connections',()=>{
 const s=N.example(),router=s.nodes[0],sw=s.nodes[1];
 assert.ok(N.configure(sw,'Fa0/3',{mode:'trunk',allowed:'10,20'}).ok);
 assert.ok(N.addRoute(router,{destination:'172.16.0.0',prefix:16,via:'192.168.10.200'}).ok);
 s.nodes[2].x=18.57;
 const imported=W.decode(W.encode(s));
 assert.deepEqual(imported.nodes,s.nodes);
 assert.deepEqual(imported.links,s.links);
 assert.ok(N.test(imported,'n3','itlab.test','http').ok);
 assert.notEqual(N.add(imported,'pc',25,25).id,'n3');
});

test('workspace import rejects occupied ports and invalid layouts',()=>{
 const raw=JSON.parse(W.encode(N.example()));
 raw.links.push(raw.links[0]);
 assert.throws(()=>W.decode(JSON.stringify(raw)));
 raw.links.pop();
 const port=raw.links[0].a.port;
 raw.links[0].a.port='';
 assert.throws(()=>W.decode(JSON.stringify(raw)));
 raw.links[0].a.port=port;
 raw.nodes[0].x='<script>';
 assert.throws(()=>W.decode(JSON.stringify(raw)));
});

test('practice awards completion only for an observed failure followed by the intended repair',()=>{
 const attempt=W.practice('dns'),values={source:'n3',destination:'itlab.test',service:'http'};
 const server=attempt.state.nodes.find(node=>node.type==='server');
 const verify=()=>N.test(attempt.state,values.source,values.destination,values.service);
 const failed=verify();
 assert.equal(failed.ok,false);
 assert.ok(N.dnsRecord(server,{name:'itlab.test',ip:'192.168.20.10'}).ok);
 W.assess(attempt,values,verify());
 assert.equal(attempt.complete,false);
 W.assess(attempt,values,failed);
 W.assess(attempt,values,verify());
 assert.equal(attempt.complete,true);
});
