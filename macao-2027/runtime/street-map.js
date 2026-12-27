// Parse the embedded OSM extract only when the street layer is unavailable.
// All drawing uses a fixed Web Mercator reference zoom, in CSS pixels.
let localStreets;
function streetIndex(map){
 if(localStreets)return localStreets;
 const streets=JSON.parse(id('street-data').textContent);
 for(const kind of ['land','park','water','house','foot','access','road','main']){
  const rows=streets[kind];
  if(!Array.isArray(rows))throw Error('離線圖層缺漏 '+kind);
  streets[kind]=rows.map(([name,points])=>{
   const bounds=L.bounds([]),path=new Path2D();
   let center;
   points.forEach(([x,y],i)=>{
    const p=map.project([22.1+y/1e5,113.5+x/1e5],17);
    bounds.extend(p);path.lineTo(p.x,p.y);
    if(i===Math.floor(points.length/2))center=p;
   });
   return {name,bounds,path,center};
  });
 }
 localStreets=streets;
 return streets;
}
function vectorStreets(map){
 const streets=streetIndex(map);
 const layer=L.gridLayer({tileSize:512,noWrap:true,maxZoom:19,keepBuffer:1,updateWhenIdle:true,
  bounds:[[22.121,113.515],[22.216,113.60]],className:'local-streets'});
 layer.createTile=({x,y,z})=>{
  const c=doc.createElement('canvas'),size=512,d=Math.min(devicePixelRatio||1,2);
  c.width=c.height=size*d;
  const ctx=c.getContext('2d'),scale=map.getZoomScale(z,17);
  const o=L.point(x,y).multiplyBy(size/scale);
  const visible=L.bounds(o,o.add([size/scale,size/scale]));
  const s=d*scale,entries={};
  for(const [kind,rows] of Object.entries(streets)){
   entries[kind]=kind==='house'&&z<16?[]:rows.filter(f=>visible.intersects(f.bounds));
  }
  ctx.fillStyle='#bddddd';ctx.fillRect(0,0,c.width,c.height);
  ctx.setTransform(s,0,0,s,-o.x*s,-o.y*s);
  ctx.lineJoin=ctx.lineCap='round';
  for(const [kind,color] of [['land','#f2efe5'],['park','#ccdfc4'],['water','#bfdfe2'],['house','#e0dcd2']]){
   ctx.fillStyle=color;
   for(const f of entries[kind])ctx.fill(f.path);
  }
  const factor=Math.max(.5,Math.min(2.8,scale**.68));
  for(const outline of [true,false]){
   for(const [kind,width] of [['foot',1.8],['access',2.4],['road',4.6],['main',6.4]]){
    if(z<15&&kind==='foot')continue;
    ctx.lineWidth=(width*factor+(outline?1.45:0))/scale;
    ctx.strokeStyle=outline?'#d7d7ca':kind==='main'?'#fff6d5':'#fff';
    for(const f of entries[kind])ctx.stroke(f.path);
   }
  }
  ctx.setTransform(d,0,0,d,0,0);ctx.font='600 12px system-ui';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=3;
  ctx.strokeStyle='#fffdf5';ctx.fillStyle='#53605e';
  const used=new Set(),labels=[];
  for(const kind of ['main','road','foot'])for(const f of entries[kind]){
   if(!f.name||used.has(f.name)||f.name.length>12)continue;
   const w=ctx.measureText(f.name).width/2;
   if(f.bounds.getSize().distanceTo(L.point(0,0))*scale<w*2)continue;
   const pt=f.center.subtract(o).multiplyBy(scale);
   if(pt.x<w+8||pt.x>size-w-8||pt.y<14||pt.y>size-14)continue;
   if(labels.some(p=>Math.abs(pt.x-p.x)<p.w+w+16&&Math.abs(pt.y-p.y)<46))continue;
   used.add(f.name);labels.push({x:pt.x,y:pt.y,w});
   ctx.strokeText(f.name,pt.x,pt.y);ctx.fillText(f.name,pt.x,pt.y);
  }
  return c;
 };
 return layer;
}
