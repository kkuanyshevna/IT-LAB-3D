(()=>{
 'use strict';
 async function physicalScene(){
  const send=(type,id)=>window.parent.postMessage({type,id},'*');
  const sendPort=(id,port)=>window.parent.postMessage({type:'itlab-room-port',id,port},'*');
  const stage=document.getElementById('room'),labels=document.getElementById('labels');
  let THREE,OrbitControls,renderer;
  try{
   THREE=await import('three');
   ({OrbitControls}=await import('three/addons/controls/OrbitControls.js'));
   renderer=new THREE.WebGLRenderer({antialias:true});
  }catch{
   send('itlab-room-error');
   return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.25;
  stage.prepend(renderer.domElement);
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x182536);
  const camera=new THREE.PerspectiveCamera(42,1,.1,90);
  const orbit=new OrbitControls(camera,renderer.domElement);
  orbit.enableDamping=true;orbit.dampingFactor=.13;orbit.minDistance=3.5;orbit.maxDistance=52;
  orbit.maxPolarAngle=Math.PI*.46;
  scene.add(new THREE.HemisphereLight(0xe5efff,0x626b68,2.5));
  const daylight=new THREE.DirectionalLight(0xffefd8,2.2);
  daylight.position.set(9,13,6);scene.add(daylight);
  const fill=new THREE.DirectionalLight(0xa7d3f6,.8);
  fill.position.set(-8,7,-8);scene.add(fill);

  const standard=(color,roughness=.62,metalness=.08)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const glow=color=>new THREE.MeshBasicMaterial({color});
  const M={
   floor:standard(0x34495a),base:standard(0x263745),wall:standard(0x40596b),trim:standard(0x658091),
   steel:standard(0x293847,.45,.45),silver:standard(0x718998,.4,.4),case:standard(0x19242e),
   wood:standard(0x986943),glass:standard(0x293e50,.28,.12),socket:standard(0x0b121b),
   gold:standard(0xc7b072,.32,.52),blue:standard(0x2f607e),rust:standard(0x755342),
   monitor:glow(0x387d91),monitorOff:glow(0x203746),label:glow(0xa0c7d6),online:glow(0x8ce9ae),offline:glow(0x586c77),
   cable:standard(0x68afd4,.63),passed:glow(0x83f4ba),failed:glow(0xf4ba7f),current:glow(0xffb25f),down:standard(0xba746e,.68)
  };
  const group=()=>new THREE.Group();
  const cube=new THREE.BoxGeometry(1,1,1);
  function box(root,x,y,z,w,h,d,material){
   const item=new THREE.Mesh(cube,material);
   item.position.set(x,y,z);item.scale.set(w,h,d);root.add(item);return item;
  }
  const room=group();scene.add(room);
  box(room,0,-.13,0,19,.26,12.8,M.base);
  box(room,0,-.02,0,18.9,.05,12.7,M.floor);
  const gridPositions=[];
  for(let x=-9;x<=9;x++)gridPositions.push(x,.009,-6.2,x,.009,6.2);
  for(let z=-6;z<=6;z++)gridPositions.push(-9.4,.009,z,9.4,.009,z);
  const grid=new THREE.BufferGeometry();
  grid.setAttribute('position',new THREE.Float32BufferAttribute(gridPositions,3));
  room.add(new THREE.LineSegments(grid,new THREE.LineBasicMaterial({color:0x4c6577,transparent:true,opacity:.55})));
  box(room,0,.8,-6.36,19,1.6,.16,M.wall);
  box(room,-9.45,.8,0,.16,1.6,12.8,M.wall);
  for(const x of [-6,-2,2,6])box(room,x,.81,-6.26,3.28,1.27,.037,M.base);
  box(room,0,1.62,-6.36,19,.075,.22,M.trim);
  box(room,-9.45,1.62,0,.22,.075,12.8,M.trim);

  function table(root,w,d,h,wood=M.wood){
   box(root,0,h,0,w,.14,d,wood);
   for(const x of [-1,1])for(const z of [-1,1])box(root,x*(w/2-.12),h/2,z*(d/2-.12),.09,h,.09,M.steel);
   box(root,0,h*.33,-d*.37,w-.18,.065,.08,M.steel);
  }
  function socket(root,x,y,z){
   const frame=box(root,x,y,z,.23,.153,.07,M.silver);
   const cavity=box(root,x,y,z+.045,.178,.098,.024,M.socket);
   const contact=box(root,x,y+.025,z+.061,.128,.018,.012,M.gold);
   const led=box(root,x+.079,y+.092,z+.049,.046,.026,.025,M.offline);
   return {anchor:new THREE.Vector3(x,y,z+.12),led,meshes:[frame,cavity,contact,led]};
  }
  function createDevice(node){
   const root=group(),ports=new Map();
   let labelHeight,screen=null;
   if(node.type==='pc'){
    table(root,2.43,1.52,.77);
    box(root,-.38,.87,-.16,.75,.08,.47,M.steel);
    box(root,-.38,1.08,-.23,.16,.43,.13,M.steel);
    box(root,-.38,1.46,-.21,1.42,.87,.13,M.case);
    screen=box(root,-.38,1.47,-.128,1.29,.73,.018,M.monitorOff);
    box(root,-.35,.868,.44,.93,.045,.38,M.case);
    for(let row=0;row<3;row++)for(let key=0;key<8;key++)box(root,-.72+key*.104,.895,.308+row*.104,.073,.013,.059,M.silver);
    box(root,.36,.875,.43,.21,.055,.32,M.steel);
    box(root,.79,.413,.08,.43,.72,.79,M.case);
    for(let i=0;i<4;i++)box(root,.79,.28+i*.058,.486,.27,.024,.017,M.trim);
    ports.set('eth0',socket(root,.79,.62,.488));
    labelHeight=2.03;
   }else if(node.type==='server'){
    box(root,0,.09,0,1.48,.16,1.3,M.silver);
    box(root,0,1.04,0,1.33,1.88,1.12,M.steel);
    box(root,0,1.04,.57,1.17,1.72,.075,M.glass);
    for(let row=0;row<5;row++){
     const y=.39+row*.29;
     box(root,0,y,.621,1.01,.24,.06,M.case);
     box(root,-.14,y,.663,.54,.035,.021,M.trim);
     box(root,.4,y,.67,.045,.042,.021,M.label);
    }
    ports.set('eth0',socket(root,.14,1.78,.635));
    labelHeight=2.16;
   }else{
    table(root,2.11,1.39,.72,M.steel);
    const router=node.type==='router',y=router?1.01:.96;
    box(root,0,y,0,1.78,router?.36:.25,.98,router?M.blue:M.steel);
    box(root,0,y,.505,1.72,router?.3:.21,.06,M.case);
    for(let i=0;i<6;i++)box(root,-.64+i*.24,y+(router?.186:.132),-.12,.11,.014,.43,M.trim);
    const layout=node.ports;
    layout.forEach((port,index)=>ports.set(port.id,socket(root,(index-(layout.length-1)/2)*.29,y-.031,.568)));
    box(root,-.72,y+.042,.551,.082,.034,.022,router?M.rust:M.label);
    labelHeight=1.53;
   }
   const button=document.createElement('button');
   button.type='button';button.className='tag';button.dataset.device=node.id;
   button.addEventListener('click',()=>send('itlab-room-select',node.id));
   labels.append(button);
   for(const [id,port] of ports){
    const label=document.createElement('button');
    label.type='button';label.className='tag port-tag';label.dataset.port=id;label.dataset.device=node.id;
    label.textContent=id;label.hidden=true;
    label.addEventListener('click',()=>sendPort(node.id,id));
    labels.append(label);port.label=label;
    for(const mesh of port.meshes)mesh.userData.port=id;
   }
   root.userData.device=node.id;
   const outline=new THREE.BoxHelper(root,0xf1c28c);
   outline.material.depthTest=false;outline.material.transparent=true;outline.material.opacity=.8;outline.renderOrder=4;
   outline.visible=false;
   outline.raycast=()=>{};
   scene.add(root,outline);
   return {root,ports,button,outline,screen,labelHeight};
  }
  const devices=new Map(),cables=group();
  scene.add(cables);
  const packet=new THREE.Mesh(new THREE.SphereGeometry(.115,14,12),M.current);
  packet.visible=false;packet.renderOrder=6;scene.add(packet);
  const cablePaths=new Map();
  let epoch=null,focusId=null,focusPorts=new Set(),activePacket=null;
  function traceCable(edge){
   const a=devices.get(edge.a.node),b=devices.get(edge.b.node);
   const pointA=a.root.localToWorld(a.ports.get(edge.a.port).anchor.clone());
   const pointB=b.root.localToWorld(b.ports.get(edge.b.port).anchor.clone());
   const floorA=new THREE.Vector3(pointA.x,.055,pointA.z+.63);
   const floorB=new THREE.Vector3(pointB.x,.055,pointB.z+.63);
   const exit=new THREE.Vector3(0,0,.29);
   const tangent=new THREE.Vector3(0,0,.21);
   const path=new THREE.CurvePath();
   path.add(new THREE.CubicBezierCurve3(pointA,pointA.clone().add(exit),floorA.clone().sub(tangent),floorA));
   path.add(new THREE.LineCurve3(floorA,floorB));
   path.add(new THREE.CubicBezierCurve3(floorB,floorB.clone().sub(tangent),pointB.clone().add(exit),pointB));
   return new THREE.TubeGeometry(path,42,.043,8,false);
  }
  function syncCables(edges){
   const liveIds=new Set(edges.map(edge=>edge.id));
   for(const [id,info] of cablePaths)if(!liveIds.has(id)){
    cables.remove(info.mesh);info.mesh.geometry.dispose();cablePaths.delete(id);
   }
   for(const edge of edges){
    const a=devices.get(edge.a.node),b=devices.get(edge.b.node);
    const coords=[a.root.position.x,a.root.position.z,b.root.position.x,b.root.position.z].join(',');
    const material=edge.path?M[edge.path]:edge.up?M.cable:M.down;
    let item=cablePaths.get(edge.id);
    if(!item){
     const mesh=new THREE.Mesh(traceCable(edge),material);
     cables.add(mesh);item={mesh,coords,from:edge.a.node};cablePaths.set(edge.id,item);
    }else if(item.coords!==coords){
     item.mesh.geometry.dispose();item.mesh.geometry=traceCable(edge);item.coords=coords;
    }
    item.mesh.material=material;
   }
  }
  function applyLayout(data){
   const replaced=epoch!==data.epoch;
   epoch=data.epoch;
   const liveIds=new Set(replaced?[]:data.nodes.map(node=>node.id));
   for(const [id,obj] of devices)if(!liveIds.has(id)){
    scene.remove(obj.root,obj.outline);obj.outline.geometry.dispose();obj.outline.material.dispose();
    obj.button.remove();for(const port of obj.ports.values())port.label.remove();devices.delete(id);
   }
   if(replaced)syncCables([]);
   for(const node of data.nodes){
    if(!devices.has(node.id))devices.set(node.id,createDevice(node));
    const obj=devices.get(node.id);
    obj.root.position.set((node.x-50)*.155,0,(node.y-50)*.098);
    for(const port of node.ports)obj.ports.get(port.id).led.material=port.up?M.online:M.offline;
    if(obj.screen)obj.screen.material=node.ports[0].up?M.monitor:M.monitorOff;
    obj.button.textContent=node.name;obj.button.setAttribute('aria-pressed',String(node.id===data.selected));
    obj.button.toggleAttribute('data-source',node.id===data.source);
    obj.outline.visible=node.id===data.selected||node.id===data.source;
    if(obj.outline.visible)obj.outline.update();
   }
   syncCables(data.links);
   if(data.focus&&data.focus!==focusId){
    const device=devices.get(data.focus);
    if(device){
     const target=device.root.position.clone();
     target.y=device.labelHeight-.45;
     orbit.target.copy(target);
     camera.position.copy(target).add(new THREE.Vector3(.48,1.34,Math.max(3.08,3.06/camera.aspect)));
     orbit.update();
    }
   }
   focusId=data.focus||null;focusPorts=new Set(data.focusPorts);
   if(!data.packet)activePacket=null;
   else if(activePacket?.key!==data.packet.key)activePacket={...data.packet,start:performance.now()};
  }
  const projected=new THREE.Vector3();
  const screenPosition=(point,value)=>Math.round((point*.5+.5)*value);
  function positionTag(button,point,width,height,display){
   projected.copy(point).project(camera);
   button.hidden=!display||projected.z<-1||projected.z>1||Math.abs(projected.x)>.96||Math.abs(projected.y)>.95;
   if(button.hidden)return;
   const left=screenPosition(projected.x,width)+'px',top=screenPosition(-projected.y,height)+'px';
   if(button.style.left!==left)button.style.left=left;
   if(button.style.top!==top)button.style.top=top;
  }
  function updateLabels(width,height){
   for(const [id,obj] of devices){
    positionTag(obj.button,obj.root.position.clone().setY(obj.labelHeight),width,height,!focusId);
    let index=0;
    for(const [name,port] of obj.ports){
     const visible=id===focusId&&focusPorts.has(name);
     if(visible){
      const point=obj.root.localToWorld(port.anchor.clone().add(new THREE.Vector3(0,index%2?.34:.14,.04)));
      positionTag(port.label,point,width,height,true);
     }else port.label.hidden=true;
     index++;
    }
   }
  }
  function fit(){
   const zoom=Math.max(1,1.21/Math.max(.65,camera.aspect));
   orbit.target.set(0,.38,0);
   camera.position.set(12*zoom,13.7*zoom,19.1*zoom);
   orbit.update();
  }
  const picking=new THREE.Raycaster(),cursor=new THREE.Vector2();
  let lastPress=null;
  renderer.domElement.addEventListener('pointerdown',event=>{lastPress=event.button===0?{x:event.clientX,y:event.clientY}:null;});
  renderer.domElement.addEventListener('pointerup',event=>{
   if(!lastPress||Math.hypot(event.clientX-lastPress.x,event.clientY-lastPress.y)>6)return;
   const bounds=renderer.domElement.getBoundingClientRect();
   cursor.set((event.clientX-bounds.left)/bounds.width*2-1,1-(event.clientY-bounds.top)/bounds.height*2);
   picking.setFromCamera(cursor,camera);
   let clicked=picking.intersectObjects([...devices.values()].map(obj=>obj.root),true)[0]?.object;
   const port=clicked?.userData.port;
   while(clicked&&!clicked.userData.device)clicked=clicked.parent;
   if(clicked){
    const id=clicked.userData.device;
    if(id===focusId&&port&&focusPorts.has(port))sendPort(id,port);
    else send('itlab-room-select',id);
   }
  });
  let active=false,frame=0,width=0,height=0;
  function draw(time){
   frame=0;
   if(!active)return;
   orbit.update();
   const cable=activePacket&&cablePaths.get(activePacket.id);
   packet.visible=Boolean(cable);
   if(cable){
    const progress=Math.max(0,Math.min(1,(time-activePacket.start)/650));
    packet.position.copy(cable.mesh.geometry.parameters.path.getPointAt(cable.from===activePacket.from?progress:1-progress));
   }
   if(width&&height){renderer.render(scene,camera);updateLabels(width,height);}
   frame=requestAnimationFrame(draw);
  }
  function resize(){
   const w=stage.clientWidth,h=stage.clientHeight;
   if(!w||!h)return;
   const first=!width;
   width=w;height=h;camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height);
   if(first)fit();
  }
  new ResizeObserver(resize).observe(stage);resize();
  window.addEventListener('message',event=>{
   if(event.source!==window.parent)return;
   const data=event.data;
   if(data?.type==='itlab-room-state'){
    applyLayout(data);
    active=data.active;
    if(active&&!frame)frame=requestAnimationFrame(draw);
   }else if(data?.type==='itlab-room-fit')fit();
   else if(data?.type==='itlab-room-pause')active=false;
  });
  send('itlab-room-ready');
 }
 window.ITLAB_PHYSICAL_FRAME=importMap=>`<!doctype html><html><head><meta charset="utf-8"><style>
  html,body,#room{margin:0;height:100%;overflow:hidden;background:#182536}
  #room{position:relative}#room canvas{display:block;touch-action:none;cursor:grab}#room canvas:active{cursor:grabbing}
  #labels{position:absolute;inset:0;pointer-events:none}
  .tag{position:absolute;transform:translate(-50%,-100%);border:1px solid #768fa0;border-radius:6px;
   padding:5px 8px;background:#142331f5;color:#e5eff4;font:600 11px/1.2 'Segoe UI',sans-serif;
   white-space:nowrap;pointer-events:auto;cursor:pointer;box-shadow:0 3px 12px #0006}
  .tag:hover,.tag[aria-pressed="true"],.tag[data-source]{border-color:#fac98c;color:#ffe0b4}
  .tag[data-source]{outline:2px solid #f6c386}
  .port-tag{border-color:#80e3bf;color:#aef5da;padding:4px 6px}
  .port-tag::after{content:'';position:absolute;top:100%;left:calc(50% - 3px);border:3px solid transparent;border-top-color:#80e3bf}
 </style>${importMap}</head><body><main id="room"><div id="labels"></div></main><script type="module">(${physicalScene.toString()})();</script></body></html>`;
})();
