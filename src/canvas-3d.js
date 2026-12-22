function canvasRenderer(T) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d",{alpha:false});
  if (!ctx) return null;
  let ratio = 1;
  let width = 1;
  let height = 1;
  const cameraMatrix = new T.Matrix4();
  const viewPoint = new T.Vector3();
  const world = new T.Vector3();
  const ndc = new T.Vector3();

  function colorString(rgb, amount) {
    return "rgb(" + rgb.map(c=>Math.min(255,Math.round(c*amount))).join(",") + ")";
  }

  function project(position, matrix, camera) {
    world.copy(position).applyMatrix4(matrix);
    viewPoint.copy(world).applyMatrix4(camera.matrixWorldInverse);
    ndc.copy(world).applyMatrix4(cameraMatrix);
    return {
      x:(ndc.x+1)*width*.5, y:(1-ndc.y)*height*.5,
      depth:-viewPoint.z, wx:world.x, wy:world.y, wz:world.z
    };
  }

  function asBounds(projected) {
    const left = Math.min(...projected.map(v=>v.x));
    const top = Math.min(...projected.map(v=>v.y));
    return {
      left, top,
      w: Math.max(...projected.map(v=>v.x))-left,
      h: Math.max(...projected.map(v=>v.y))-top,
      depth: projected.reduce((sum,v)=>sum+v.depth,0)/projected.length
    };
  }

  function addMesh(object,camera,jobs) {
    if (!object.isMesh) return;
    const material = object.material;
    const geo = object.geometry;
    const points = geo.getAttribute("position");
    const layer = object.userData.canvasLayer ?? 0;
    const point = new T.Vector3();
    const vertices = Array.from({length:points.count},(_,i) => project(point.fromBufferAttribute(points,i),object.matrixWorld,camera));
    if (material.isShaderMaterial) {
      const area = asBounds(vertices);
      const {tint,accent,opacity} = material.uniforms;
      if (opacity.value > 0) jobs.push({type:"aura", layer, ...area, color:tint.value.getHexString(), accent:accent.value.getHexString()});
      return;
    }
    if (material.map?.image) {
      jobs.push({type:"texture", layer, ...asBounds(vertices), image:material.map.image});
      return;
    }
    if (!material.color) return;
    const hex = material.color.getHex();
    const rgb = [(hex>>16)&255,(hex>>8)&255,hex&255];
    const shades = new Map();
    const colors = material.vertexColors ? geo.getAttribute("color") : null;
    const faceColor = colors ? new T.Color() : null;
    const groups = geo.index;
    const count = groups ? groups.count : points.count;
    for (let i=0;i<count;i+=3) {
      const ai = groups ? groups.getX(i) : i;
      const bi = groups ? groups.getX(i+1) : i+1;
      const ci = groups ? groups.getX(i+2) : i+2;
      const a = vertices[ai];
      const b = vertices[bi];
      const c = vertices[ci];
      if (!a || !b || !c || Math.min(a.depth,b.depth,c.depth) <= .075) continue;
      if (Math.max(a.x,b.x,c.x)<0 || Math.min(a.x,b.x,c.x)>width ||
          Math.max(a.y,b.y,c.y)<0 || Math.min(a.y,b.y,c.y)>height) continue;
      const area = (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      if (area>=-.1 && !(material.side===T.DoubleSide && area>.1)) continue;
      const abx=b.wx-a.wx, aby=b.wy-a.wy, abz=b.wz-a.wz;
      const acx=c.wx-a.wx, acy=c.wy-a.wy, acz=c.wz-a.wz;
      const nx=aby*acz-abz*acy, ny=abz*acx-abx*acz, nz=abx*acy-aby*acx;
      const nLength = Math.hypot(nx,ny,nz);
      if (nLength < .0000001) continue;
      const light = (-nx*.52+ny*.62+nz*.59)/nLength;
      const bounce = (nx*.48+ny*.31+nz*.72)/nLength;
      const brightness = material.isMeshBasicMaterial
        ? 1
        : .62+.55*Math.max(light,0)+.16*Math.max(bounce,0);
      const bin = Math.round(brightness*44);
      let fill;
      if (colors) {
        faceColor.setRGB(
          (colors.getX(ai)+colors.getX(bi)+colors.getX(ci))/3,
          (colors.getY(ai)+colors.getY(bi)+colors.getY(ci))/3,
          (colors.getZ(ai)+colors.getZ(bi)+colors.getZ(ci))/3
        );
        const tint=faceColor.getHex();
        fill=colorString([(tint>>16)&255,(tint>>8)&255,tint&255],bin/44);
      } else {
        if (!shades.has(bin)) shades.set(bin,colorString(rgb,bin/44));
        fill=shades.get(bin);
      }
      jobs.push({type:"triangle",layer,a,b,c,depth:(a.depth+b.depth+c.depth)/3,fill});
    }
  }

  function paint(job) {
    if (job.type==="texture") {
      ctx.drawImage(job.image,job.left,job.top,job.w,job.h);
      return;
    }
    if (job.type==="aura") {
      ctx.save();
      ctx.translate(job.left+job.w/2,job.top+job.h*.49);
      ctx.scale(job.w/2,job.h/2);
      const gradient=ctx.createRadialGradient(0,0,.07,0,0,1);
      gradient.addColorStop(0,"#"+job.color+"c6");
      gradient.addColorStop(.42,"#"+job.color+"ae");
      gradient.addColorStop(.6,"#"+job.color+"90");
      gradient.addColorStop(.77,"#"+job.accent+"62");
      gradient.addColorStop(1,"#"+job.accent+"00");
      ctx.globalCompositeOperation="screen";
      ctx.fillStyle=gradient;
      ctx.fillRect(-1,-1,2,2);
      ctx.restore();
      return;
    }

    const {a,b,c,fill}=job;
    ctx.fillStyle=fill;
    ctx.strokeStyle=fill;
    ctx.lineWidth=.42;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);
    ctx.lineTo(c.x,c.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  return {
    domElement:canvas,
    shadowMap:{},
    setPixelRatio(value) { ratio=value; },
    setSize(w,h) {
      width=w;
      height=h;
      canvas.width=Math.max(1,Math.round(w*ratio));
      canvas.height=Math.max(1,Math.round(h*ratio));
    },
    render(scene,camera) {
      if (width<2 || height<2) return;
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      cameraMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      const jobs=[];
      scene.traverseVisible(object=>addMesh(object,camera,jobs));
      jobs.sort((a,b)=>a.layer-b.layer || b.depth-a.depth);
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.fillStyle="#"+scene.background.getHexString();
      ctx.fillRect(0,0,width,height);
      jobs.forEach(paint);
    }
  };
}
