import * as THREE from 'three';
// Sony alpha7 V top controls reconstructed from the supplied top product view.
// Units: mm. +Y is up, +Z is the lens/front, and -X is the handgrip.
export function addTopControls(ctx) {
  const {root,resources,texture,mat,mesh,rounded,box,cylinder,ring,label,materials,M}=ctx;
  const {body,rubber,black,satin,metal,darkMetal,red}=materials;
  // The Top preset puts the front at the top of the screen and grip at right.
  const printTop=[-M/2,0,M];
  const topUp=[0,0,0];
  const ink='#e6e7e5';
  // Ink uses the supporting cylinder's own cap/side UVs. It cannot separate
  // from the control when inspected obliquely or when the assembly is moved.
  function capInk(control,map,printRadius,description){
    const geometry=control.geometry,position=geometry.attributes.position,uv=geometry.attributes.uv;
    const cap=geometry.groups.find(g=>g.materialIndex===1);
    const visited=new Set();
    for(let i=cap.start;i<cap.start+cap.count;i++){
      const vertex=geometry.index?geometry.index.getX(i):i;
      if(visited.has(vertex))continue;visited.add(vertex);
      uv.setXY(vertex,.5-position.getX(vertex)/(2*printRadius),
        .5+position.getZ(vertex)/(2*printRadius));
    }
    uv.needsUpdate=true;
    const base=Array.isArray(control.material)?control.material[0]:control.material;
    const inkMaterial=base.clone();inkMaterial.color.set(0xffffff);inkMaterial.map=map;
    inkMaterial.transparent=false;inkMaterial.depthWrite=true;inkMaterial.polygonOffset=false;
    resources.materials.add(inkMaterial);control.material=[base,inkMaterial,base];
    control.userData.surfaceInk={description,method:'native supporting cap UV',offsetMm:0,
      outwardNormal:[0,1,0],vertices:visited.size};
    return control;
  }
  function capMap(radius,base,paint){
    return texture(1024,1024,(c,w,h)=>{
      c.fillStyle=base;c.fillRect(0,0,w,h);c.save();c.translate(w/2,h/2);
      c.scale(w/(2*radius),h/(2*radius));paint(c);c.restore();
    });
  }
  const group=(name,pos,rot=[0,0,0])=>{
    const o=new THREE.Group();o.name=name;o.position.set(...pos);o.rotation.set(...rot);root.add(o);return o;
  };
  const bright=mat({color:0xddddda,roughness:.7,metalness:0});
  const rim=mat({color:0x1e2023,roughness:.37,metalness:.36});

  // A continuous rounded knurl profile avoids the sharp projecting corners of
  // separate box teeth. Each sleeve remains in its dial's own rotary group.
  function knurledDial(name,position,radius,height,{teeth=72,lock=false,paint=null}={}) {
    const dial=group(name,position);dial.userData={controlType:'rotary dial',axis:'+Y',radius,
      knurlTeeth:teeth,roundedKnurlProfile:true,lockPieces:lock?1:0};
    cylinder(radius-.22,height,rim,name+' solid barrel',[0,0,0],topUp,96,dial);
    const crown=cylinder(radius-.57,.65,satin,name+' upper chamfer',[0,height/2-.02,0],topUp,96,dial);
    const segments=teeth*12,vertices=[],indices=[];
    // Fine machined teeth have a short, rounded flat crest and a clear valley.
    // They roll into the barrel at both ends instead of ending in square tips.
    const profile=[[-.475,-.40,0],[-.465,-.33,.18],[-.447,-.285,.65],[-.415,-.25,1],
      [.415,-.25,1],[.447,-.285,.65],[.465,-.33,.18],[.475,-.40,0]];
    for(const [y,inset,blend] of profile){
      for(let i=0;i<segments;i++){
        const a=i/segments*2*M;
        const phase=i%12/12,distance=Math.min(phase,1-phase);
        const crest=distance<=.10?1:distance>=.40?0:
          .5+.5*Math.cos((distance-.10)/.30*M);
        const r=radius+inset+.32*blend*crest;
        vertices.push(Math.cos(a)*r,y*height,Math.sin(a)*r);
      }
    }
    for(let row=0;row<profile.length-1;row++)for(let i=0;i<segments;i++){
      const next=(i+1)%segments,a=row*segments+i,b=row*segments+next,
        c=(row+1)*segments+i,d=(row+1)*segments+next;
      indices.push(a,c,b,b,c,d);
    }
    const knurlGeometry=new THREE.BufferGeometry();
    knurlGeometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    knurlGeometry.setIndex(indices);knurlGeometry.computeVertexNormals();
    mesh(knurlGeometry,darkMetal,name+' rounded continuous knurled sleeve',[0,0,0],topUp,dial);
    if(paint)capInk(crown,paint,radius-.73,name+' printed crown');
    if(lock){
      // One moulded cap with a rounded lip, seated through the crown surface.
      // Its concealed lower edge overlaps the crown instead of forming a second
      // visible puck beneath the lock button.
      const lockProfile=[[0,.20],[2.30,.20],[2.48,.23],[2.61,.33],[2.64,.52],
        [2.59,.72],[2.46,.84],[2.25,.88],[0,.88]]
        .map(([r,y])=>new THREE.Vector2(r,height/2+y));
      mesh(new THREE.LatheGeometry(lockProfile,96),rubber,name+' recessed centre lock',[0,0,0],topUp,dial);
    }
    return dial;
  }

  const brushedCrown=texture(512,512,(c,w,h)=>{
    c.fillStyle='#202225';c.fillRect(0,0,w,h);
    const g=c.createConicGradient(0,w/2,h/2);
    for(const [stop,color] of [[0,'#282a2d'],[.2,'#17191c'],[.39,'#343639'],[.57,'#191b1d'],[.78,'#303235'],[1,'#282a2d']])g.addColorStop(stop,color);
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.strokeStyle='rgba(175,180,185,.055)';c.lineWidth=.6;
    for(let radius=20;radius<w/2;radius+=2.5){c.beginPath();c.arc(w/2,h/2,radius,0,2*M);c.stroke();}
  });

  const modeMap=texture(1024,1024,(c,w,h)=>{
    c.fillStyle='#222427';c.fillRect(0,0,w,h);
    const gradient=c.createConicGradient(0,w/2,h/2);
    for(const [a,color] of [[0,'#2f3134'],[.22,'#1b1d20'],[.45,'#343639'],[.68,'#191b1e'],[1,'#2f3134']])gradient.addColorStop(a,color);
    c.fillStyle=gradient;c.fillRect(0,0,w,h);
    // Clockwise from front: S, M, then the outlined 1/2/3 recall bank.
    const positions=[['S',0],['M',45],['1',90],['2',135],['3',180],['AUTO',225],['P',270],['A',315]];
    for(const [text,degrees] of positions){
      const a=degrees*M/180;c.save();c.translate(w/2+Math.sin(a)*w*.347,h/2-Math.cos(a)*h*.347);c.rotate(a);
      if(text==='AUTO'){
        c.fillStyle='#4d9996';c.fillRect(-139,-48,278,96);c.fillStyle='#f0f0e9';
        c.font='500 76px Arial, sans-serif';
      }else{c.fillStyle=ink;c.font='500 110px Arial, sans-serif';}
      c.textAlign='center';c.textBaseline='middle';c.fillText(text,0,4);c.restore();
    }
    c.strokeStyle='#d8d9d7';c.lineWidth=10;c.lineCap='round';
    c.beginPath();c.arc(w/2,h/2,w*.443,-M*.12,M*.58);c.stroke();
    // The inner recall-bank line parallels the outer arc, as on the reference.
    c.lineWidth=7;c.beginPath();c.arc(w/2,h/2,w*.251,-M*.12,M*.58);c.stroke();
    for(const a of [-M*.12,M*.58]){c.beginPath();c.moveTo(w/2+Math.cos(a)*w*.252,h/2+Math.sin(a)*h*.252);c.lineTo(w/2+Math.cos(a)*w*.443,h/2+Math.sin(a)*h*.443);c.stroke();}
  });

  // Mode assembly moved away from the EVF shell so its entire circumference shows.
  const modeX=-28,modeZ=4.5;
  const lowerCollar=cylinder(10.95,2.75,black,'Still movie S&Q lower switch collar',[modeX,29.5,modeZ],topUp,96);
  cylinder(10.4,.65,rim,'Mode collar upper shoulder',[modeX,31.05,modeZ],topUp,96);
  const mode=knurledDial('P A S M 1 2 3 AUTO mode dial',[modeX,34.4,modeZ],10.1,6.1,{teeth:84,paint:modeMap});
  mode.userData.referenceClockwise=['S','M','1','2','3','AUTO','P','A'];
  // The small selector grows from the lower collar. Its inner and outer edges
  // follow that collar's circle instead of being a skewed rectangular button.
  const selectorAngle=Math.atan2(2.2,11.4),selectorHalfAngle=.225;
  const selectorInner=9.2,selectorOuter=12.0,selectorHeight=2.05;
  const selector=group('Still movie S&Q selector tab',[modeX,30.25,modeZ]);
  const selectorOutline=new THREE.Shape();
  const selectorA0=M/2-selectorAngle+selectorHalfAngle,
    selectorA1=M/2-selectorAngle-selectorHalfAngle;
  selectorOutline.absarc(0,0,selectorOuter,selectorA0,selectorA1,true);
  selectorOutline.lineTo(Math.cos(selectorA1)*selectorInner,Math.sin(selectorA1)*selectorInner);
  selectorOutline.absarc(0,0,selectorInner,selectorA1,selectorA0,false);
  selectorOutline.closePath();
  const selectorGrip=texture(512,256,(c,w,h)=>{
    c.fillStyle='#c4c4c4';c.fillRect(0,0,w,h);
    for(let i=0;i<4;i++){
      const x=w*(.20+i*.20),half=w*.030,y=h*.18,length=h*.70,r=h*.055;
      const g=c.createLinearGradient(x-half,0,x+half,0);
      g.addColorStop(0,'#c4c4c4');g.addColorStop(.25,'#969696');
      g.addColorStop(.5,'#454545');g.addColorStop(.75,'#969696');g.addColorStop(1,'#c4c4c4');
      c.fillStyle=g;c.beginPath();c.moveTo(x-half+r,y);c.lineTo(x+half-r,y);
      c.quadraticCurveTo(x+half,y,x+half,y+r);c.lineTo(x+half,y+length-r);
      c.quadraticCurveTo(x+half,y+length,x+half-r,y+length);c.lineTo(x-half+r,y+length);
      c.quadraticCurveTo(x-half,y+length,x-half,y+length-r);c.lineTo(x-half,y+r);
      c.quadraticCurveTo(x-half,y,x-half+r,y);c.fill();
    }
  });
  selectorGrip.colorSpace=THREE.NoColorSpace;
  const selectorCap=rim.clone();selectorCap.bumpMap=selectorGrip;selectorCap.bumpScale=.18;
  resources.materials.add(selectorCap);
  const selectorUV=(vertices,index)=>{
    const x=vertices[index*3],z=vertices[index*3+1];
    return new THREE.Vector2((Math.atan2(x,z)-selectorAngle+selectorHalfAngle)/(2*selectorHalfAngle),
      (Math.hypot(x,z)-selectorInner)/(selectorOuter-selectorInner));
  };
  const selectorGeometry=new THREE.ExtrudeGeometry(selectorOutline,{depth:selectorHeight,
    bevelEnabled:true,bevelSegments:5,bevelSize:.20,bevelThickness:.12,curveSegments:48,
    UVGenerator:{
      generateTopUV:(geometry,vertices,a,b,c)=>[a,b,c].map(i=>selectorUV(vertices,i)),
      generateSideWallUV:(geometry,vertices,a,b,c,d)=>[a,b,c,d].map(i=>selectorUV(vertices,i))
    }});
  selectorGeometry.rotateX(M/2);selectorGeometry.translate(0,selectorHeight/2,0);
  selectorGeometry.computeVertexNormals();
  mesh(selectorGeometry,[selectorCap,rim],'Selector moulded curved body',[0,0,0],topUp,selector);
  selector.userData={controlType:'Still movie S&Q selector',followsModeCollar:true,
    radialAngle:selectorAngle,tangentAngle:selectorAngle,innerRadius:selectorInner,
    outerRadius:selectorOuter+.20,crownY:31.395,collarOverlapMm:1.75,gripChannels:4};
  const switchLegend=texture(2048,256,(c,w,h)=>{
    c.fillStyle='#08090a';c.fillRect(0,0,w,h);
    // Cylinder side U runs around the circumference; the texture seam is behind.
    c.save();c.translate(w/2,h/2);c.scale(w/(2*M*10.95),h/2.75);
    c.strokeStyle=ink;c.fillStyle=ink;c.lineWidth=.18;c.lineJoin='round';
    c.strokeRect(-7.55,-.55,1.65,1.10);c.fillRect(-7.15,-.85,.65,.32);
    c.beginPath();c.arc(-6.72,0,.34,0,2*M);c.stroke();
    c.fillRect(-.85,-.52,1.45,1.04);c.beginPath();c.moveTo(.65,-.28);
    c.lineTo(1.40,-.65);c.lineTo(1.40,.65);c.lineTo(.65,.28);c.fill();
    c.font='500 1.55px Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText('S&Q',6.30,0);c.restore();
  });
  switchLegend.wrapS=THREE.RepeatWrapping;switchLegend.offset.x=.5;
  const collarInk=black.clone();collarInk.color.set(0xffffff);collarInk.map=switchLegend;
  resources.materials.add(collarInk);lowerCollar.material=[collarInk,black,black];
  lowerCollar.userData.surfaceInk={description:'Still photo movie S&Q collar legends',
    method:'native cylindrical side UV',offsetMm:0,outwardNormal:'radial +XZ'};
  const index=label('',.65,2.15,[modeX,28.63,modeZ-13.05],printTop,
    {color:ink,icon:'index',support:'body'});
  index.name='Fixed mode index behind dial';

  // The two rear command wheels each have their own seated spindle/overlap.
  cylinder(8.3,1.8,black,'Inner rear dial seated spindle',[-42.5,29.05,-12.7],topUp,64);
  knurledDial('Inner rear command wheel',[-42.5,32.35,-12.7],8.05,5.1,{teeth:64,paint:brushedCrown});
  cylinder(8.05,2.8,black,'Outer rear dial seated spindle',[-59.1,29.65,-7.9],topUp,64);
  knurledDial('Outer rear command wheel with centre lock',[-59.1,33.0,-7.9],7.8,5.4,{teeth:72,lock:true,paint:brushedCrown});

  // C2 and the red-ring record key sit to the front/right of the mode assembly.
  cylinder(4.55,1.35,black,'C2 button moulded socket',[-40.1,29.05,16.0],topUp,64);
  const c2=cylinder(3.78,1.75,rubber,'C2 raised key',[-40.1,30.45,16.0],topUp,64);
  capInk(c2,capMap(3.78,'#0b0c0d',c=>{c.fillStyle=ink;c.font='500 2.12px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText('C2',0,.08,4.28);}),3.78,'C2 key legend');
  cylinder(4.72,3.0,black,'Record button moulded socket',[-54.3,29.55,15.9],topUp,64);
  const record=cylinder(3.83,1.5,rubber,'Record raised button',[-54.3,31.35,15.9],topUp,64);
  capInk(record,capMap(3.83,'#0b0c0d',c=>{c.strokeStyle='#9b291d';c.lineWidth=.46;c.beginPath();c.arc(0,0,2.90,0,2*M);c.stroke();}),3.83,'Record circular red ink');

  // A sloped seated shutter assembly, never a free-floating square platform.
  const shutter=group('Seated power switch and shutter assembly',[-48,33.7,34.0],[.13,0,0]);
  // Planar corner radius is independent of the shell thickness. A RoundedBox
  // would clamp these6mm corners to half the3.2mm height and look square.
  const shutterOutline=new THREE.Shape();const sx=-12.55,sz=-12.85,sw=25.1,sd=25.7,sr=6.25;
  shutterOutline.moveTo(sx+sr,sz);shutterOutline.lineTo(sx+sw-sr,sz);shutterOutline.quadraticCurveTo(sx+sw,sz,sx+sw,sz+sr);shutterOutline.lineTo(sx+sw,sz+sd-sr);shutterOutline.quadraticCurveTo(sx+sw,sz+sd,sx+sw-sr,sz+sd);shutterOutline.lineTo(sx+sr,sz+sd);shutterOutline.quadraticCurveTo(sx,sz+sd,sx,sz+sd-sr);shutterOutline.lineTo(sx,sz+sr);shutterOutline.quadraticCurveTo(sx,sz,sx+sr,sz);shutterOutline.closePath();
  const shutterShellGeometry=new THREE.ExtrudeGeometry(shutterOutline,{depth:2.5,bevelEnabled:true,bevelSegments:5,bevelSize:.35,bevelThickness:.35,curveSegments:40});shutterShellGeometry.rotateX(-M/2);shutterShellGeometry.translate(0,-1.25,0);shutterShellGeometry.computeVertexNormals();
  mesh(shutterShellGeometry,body,'Shutter shoulder integrated plinth',[0,0,0],[0,0,0],shutter);
  cylinder(8.15,1.7,black,'Power switch outer recessed seat',[0,1.75,0],topUp,72,shutter);
  const power=cylinder(7.25,1.8,rim,'Power ON OFF rotating ring',[0,2.45,0],topUp,72,shutter);
  capInk(power,capMap(7.25,'#1e2023',c=>{c.save();c.translate(5.55,3.89);c.rotate(.55);c.fillStyle=ink;c.fillRect(-.375,-.675,.75,1.35);c.restore();}),7.25,'Power switch white position index');
  cylinder(6.12,1.05,black,'Shutter release retaining bevel',[0,3.35,0],topUp,72,shutter);
  const shutterCap=cylinder(5.54,1.22,satin,'Shutter release brushed metal button',[0,4.03,0],topUp,72,shutter);
  capInk(shutterCap,brushedCrown,5.13,'Shutter brushed crown');
  rounded(2.1,1.3,4.2,.6,black,'Power switch forward thumb tab',[0,3.02,8.0],[0,0,0],shutter);
  // Parent label() has no parent argument, so attach and transform locally here.
  for(const [text,pos,width] of [['OFF',[-10.0,1.88,-1.5],4.4],['ON',[-9.9,1.88,-7.0],3.5]]){
    const o=label(text,width,2.0,[0,0,0],printTop,{weight:600,color:ink,support:'body'});
    shutter.add(o);o.position.set(...pos);o.rotation.set(...printTop);
  }
  shutter.userData.foundation={mainDeckTop:28.4,shutterFoundationTop:33.3,
    plinthNominalBottom:32.1,requiresContinuousSupport:true};

  // Left shoulder markings. Greek alpha and Roman V match the provided photo.
  label('α7 V',9.6,2.8,[45.5,28.57,-16.1],printTop,{font:'Arial, sans-serif',weight:500,color:ink,support:'body'});
  const phase=group('Sensor focal plane mark',[45.8,28.6,8.4]);
  label('',5.0,2.8,[0,0,0],printTop,{color:ink,icon:'focal',support:'body'},phase);


  root.userData.topControls={reference:'42c9e5dc535530fd2aa7065e0297d98d.avif',
    units:'millimetres',deckHeight:28.4,modeCentre:[modeX,34.4,modeZ],
    modeOuterRadius:10.1,modeCrownHeight:37.79,printOrientation:'front up, grip right',
    shutterCentre:[-48,33.7,34],collarSeparate:true,physicalKnurlGeometry:true};
  return {mode,shutter};
}
