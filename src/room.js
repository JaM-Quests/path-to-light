function panorama(morning) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 500;
  const context = canvas.getContext("2d");
  const sky = context.createLinearGradient(0, 0, 0, 437);
  sky.addColorStop(0, morning ? "#445b87" : "#182644");
  sky.addColorStop(.63, morning ? "#d894a0" : "#585175");
  sky.addColorStop(1, morning ? "#ffdbab" : "#aa777e");
  context.fillStyle = sky;
  context.fillRect(0, 0, 640, 500);
  if (morning) {
    const light = context.createRadialGradient(387, 350, 2, 387, 350, 165);
    light.addColorStop(0, "rgba(255,235,176,1)");
    light.addColorStop(1, "rgba(255,206,145,0)");
    context.fillStyle = light;
    context.fillRect(0, 0, 640, 500);
    context.fillStyle = "#ffebbc";
    context.beginPath();
    context.arc(387, 349, 17, 0, Math.PI * 2);
    context.fill();
  }
  [
    { color: morning ? "#857b91" : "#544d6a", points: [[0,360],[105,282],[176,331],[251,278],[341,344],[461,269],[580,301],[640,287]] },
    { color: morning ? "#655c79" : "#393952", points: [[0,422],[91,326],[165,347],[217,318],[364,404],[497,306],[591,341],[640,320]] },
    { color: morning ? "#454660" : "#262a43", points: [[0,453],[131,384],[254,406],[339,359],[453,394],[540,372],[640,423]] }
  ].forEach(({color, points}) => {
    context.fillStyle = color;
    context.beginPath();
    for (const [index, [x, y]] of points.entries()) {
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.lineTo(640, 500);
    context.lineTo(0, 500);
    context.closePath();
    context.fill();
  });
  return canvas;
}

function createRoom(element) {
  const photo = element.querySelector(".room-photo");
  const image = photo.querySelector(".room-photo-image");
  const tint = photo.querySelector(".room-photo-aura");
  const animation = element.querySelector(".room-animation");
  let hasArtwork = true;
  let animatedRoom;
  let view;

  image.addEventListener("error", () => {
    hasArtwork = false;
    if (view) update(view);
  });
  image.src = ROOM_ARTWORK;
  photo.style.setProperty("--room-artwork", 'url("' + ROOM_ARTWORK + '")');

  function update(next) {
    view = next;
    const heartMoment = next.session === "heart" && (next.props === "embrace" || next.mood === "success");
    const useAnimation = !hasArtwork || heartMoment || next.mood === "birthday";
    photo.hidden = useAnimation;
    animation.hidden = !useAnimation;
    if (useAnimation) {
      animatedRoom ??= createAnimatedRoom(animation);
      animatedRoom.update(next);
      return;
    }

    const [first, second] = next.aura ?? [];
    const primary = GAME.aura[first];
    tint.hidden = !primary || (first === "violet" && !second);
    if (primary) {
      tint.style.setProperty("--aura-first", primary.color);
      tint.style.setProperty("--aura-second", GAME.aura[second]?.color ?? primary.color);
    }
    photo.dataset.sunlit = String(next.mood === "success");
  }

  return { update };
}

function createAnimatedRoom(element) {
  if (!globalThis.SceneKit) return createStillRoom(element);

  const T = globalThis.SceneKit;
  let renderer, hardware = true;
  try {
    renderer = new T.WebGLRenderer({antialias:true, alpha:false, powerPreference:"low-power"});
  } catch {
    hardware = false;
    renderer = canvasRenderer(T);
    if (!renderer) return createStillRoom(element);
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  element.append(renderer.domElement);
  element.dataset.renderMode = hardware ? "webgl-3d" : "canvas-3d";

  const scene = new T.Scene();
  scene.background = new T.Color("#201d2e");
  const camera = new T.PerspectiveCamera(39, 1, .1, 35);
  camera.position.set(.03, 1.6, 5.15);
  camera.lookAt(0, 1.46, .05);

  const standard = (color, roughness = .86) => new T.MeshStandardMaterial({color, roughness});
  const lampShade = new T.MeshBasicMaterial({color:"#f5c69b", toneMapped:false});
  const unitSphere = new T.SphereGeometry(1, hardware ? 22 : 15, hardware ? 16 : 11);
  const wood = standard("#4e3540");
  const timber = standard("#29222f");
  const brass = standard("#ae7f5a", .52);
  const wall = standard("#393148");
  const chairCloth = standard("#65394e");
  const cushionCloth = standard("#744457");
  const skin = standard("#d69a7c", .66);
  const skinWarm = standard("#bd795f", .79);
  const skinLight = standard("#e3a589", .79);
  const hair = standard("#3e3036");
  const hairLight = standard("#57444a");
  const greyHair = standard("#9a7f7d");
  const pants = standard("#343c52");
  const shoes = standard("#29242f");
  const sweater = standard("#426d73");
  const hem = standard("#294d57");

  function mesh(geometry, material, position, parent = scene, shadows = true) {
    const object = new T.Mesh(geometry, material);
    object.position.set(...position);
    object.castShadow = shadows;
    object.receiveShadow = shadows;
    parent.add(object);
    return object;
  }

  function box(pos, size, material, parent, radius = 0, shadows = true) {
    const geo = radius
      ? new T.RoundedBoxGeometry(...size, hardware ? 3 : 1, radius)
      : new T.BoxGeometry(...size);
    return mesh(geo, material, pos, parent, shadows);
  }

  function ellipse(pos, scale, material, parent, shadows = true) {
    const object = mesh(unitSphere, material, pos, parent, shadows);
    object.scale.set(...scale);
    return object;
  }

  function cylinder(pos, top, bottom, height, material, parent) {
    return mesh(new T.CylinderGeometry(top, bottom, height, hardware ? 28 : 18), material, pos, parent);
  }

  function between(start, end, radius, material, parent, depthScale = 1) {
    const a = new T.Vector3(...start);
    const b = new T.Vector3(...end);
    const direction = b.clone().sub(a);
    const center = a.clone().add(b).multiplyScalar(.5);
    const object = mesh(new T.CapsuleGeometry(radius, direction.length(), 5, 12), material, center.toArray(), parent);
    object.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
    object.scale.z = depthScale;
    return object;
  }

  const ambient = new T.HemisphereLight("#e3d8fb", "#4b304a", 1.88);
  scene.add(ambient);
  const key = new T.DirectionalLight("#f4d0c0", 2.2);
  key.position.set(-3.2, 4.65, 3.9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {left:-4.6, right:4.6, top:5, bottom:-3.6, near:.5, far:16});
  key.shadow.normalBias = .032;
  scene.add(key);
  const fill = new T.PointLight("#b5abe7", 9.5, 9.5, 2);
  fill.position.set(1.7, 2.8, 2.7);
  scene.add(fill);
  const lampLight = new T.PointLight("#ffb67e", 13, 7, 2);
  lampLight.position.set(2.64, 2.32, -.82);
  scene.add(lampLight);

  const floorBody = box([0,-.08,-.2], [15,.16,9.3], standard("#392d3e"), undefined, 0);
  floorBody.userData.canvasLayer = -2;
  const floorShades = ["#473745","#423341","#3e303d","#4a3844"].map(color => standard(color));
  for (let row = 0; row < 20; row++) {
    const plank = box([row * .51 - 4.85,.004,-.05], [.495,.016,8.8], floorShades[row % floorShades.length], undefined, 0);
    plank.userData.canvasLayer = -2;
  }
  for (const [position,size] of [
    [[0,2.1,-3.85],[17,4.4,.33]], [[-7,2.1,-.65],[.25,4.4,8]], [[7,2.1,-.65],[.25,4.4,8]]
  ]) {
    const roomWall = box(position,size,wall);
    roomWall.userData.canvasLayer = -3;
  }
  box([0,.12,-3.65], [14,.22,.07], timber);
  box([0,.28,-3.66], [14,.043,.05], wood);
  const carpetEdge = ellipse([0,.022,.03], [2.67,.019,2.29], standard("#64475c"));
  const carpetCenter = ellipse([0,.039,.03], [2.51,.013,2.13], standard("#544155"));
  carpetEdge.userData.canvasLayer = -1;
  carpetCenter.userData.canvasLayer = -.5;

  const darkWindow = new T.CanvasTexture(panorama(false));
  const dawnWindow = new T.CanvasTexture(panorama(true));
  for (const texture of [darkWindow, dawnWindow]) texture.colorSpace = T.SRGBColorSpace;
  const windowView = new T.MeshBasicMaterial({map:darkWindow, toneMapped:false});
  mesh(new T.PlaneGeometry(3.43, 2.51), windowView, [-2.64,2.47,-3.62], scene, false);
  box([-4.4,2.48,-3.52],[.115,2.72,.16],wood);
  box([-.88,2.48,-3.52],[.115,2.72,.16],wood);
  box([-2.64,3.8,-3.52],[3.62,.12,.17],wood);
  box([-2.64,1.18,-3.47],[3.73,.14,.29],wood);
  box([-2.64,2.48,-3.5],[.073,2.55,.13],timber);
  box([-2.64,2.45,-3.52],[3.45,.055,.12],timber);

  box([3.78,1.45,-3.4],[2.12,2.97,.34],timber,undefined,.03);
  for (const x of [2.74,4.83]) box([x,1.48,-3.08],[.13,3.04,.47],wood,undefined,.019);
  const bookColors = ["#8b5963","#596c80","#7a646c","#82715d","#536f6d","#725667","#a57569"].map(color => standard(color));
  for (let shelf = 0; shelf < 4; shelf++) {
    const y = .32 + shelf * .68;
    box([3.79,y,-3.12],[2.16,.095,.55],wood,undefined,.017);
    let x = 2.98;
    for (let i = 0; i < 10; i++) {
      const width = .09 + ((i + shelf * 3) % 4) * .023;
      const height = .24 + ((i * 3 + shelf) % 5) * .051;
      const mat = bookColors[(i * 3 + shelf) % bookColors.length];
      const book = box([x,y + .048 + height / 2,-2.99],[width,height,.23],mat,undefined,.012);
      if (i === 6) book.rotation.z = .09;
      if (i % 3 === 0) box([x,y + .08 + height * .7,-2.87],[width * .67,.013,.012],brass);
      x += width + .026;
    }
  }
  box([3.79,3.02,-3.12],[2.16,.12,.55],wood,undefined,.021);

  const lampX = 2.63;
  cylinder([lampX,.039,-.83],.31,.27,.078,timber);
  cylinder([lampX,1.17,-.83],.027,.034,2.28,brass);
  mesh(new T.CylinderGeometry(.235,.43,.42,36,1,true),lampShade,[lampX,2.35,-.83]);
  ellipse([lampX,2.25,-.83],[.11,.11,.11],lampShade,undefined,false);

  const tableX = -1.57;
  const tableZ = .13;
  cylinder([tableX,.57,tableZ],.44,.44,.096,wood);
  for (const [dx,dz] of [[-.25,.12],[.25,.12],[0,-.25]]) {
    between([tableX+dx,.11,tableZ+dz],[tableX+dx*.79,.49,tableZ+dz*.79],.036,timber);
  }
  const cover = standard("#334e57");
  const pages = standard("#d4b8aa");
  const journal = box([tableX-.09,.642,tableZ+.13],[.34,.073,.25],cover,undefined,.021);
  journal.rotation.y = -.21;
  const paper = box([tableX-.09,.65,tableZ+.138],[.31,.041,.23],pages,undefined,.009);
  paper.rotation.y = -.21;
  const pottery = standard("#d5a589");
  const cup = cylinder([tableX+.19,.704,tableZ-.16],.092,.075,.16,pottery);
  const tea = standard("#69433b");
  cylinder([tableX+.19,.781,tableZ-.16],.078,.078,.012,tea);
  const handle = mesh(new T.TorusGeometry(.062,.014,9,24),pottery,[tableX+.28,.717,tableZ-.16]);
  handle.rotation.y = -.19;
  cup.receiveShadow = true;

  const plantPos = [2.02,.08,-2.29];
  cylinder(plantPos,.27,.21,.33,standard("#815665"));
  const leaves = ["#486d63","#52755d","#6c8266"].map(color => standard(color));
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.39;
    const spread = .19 + (i % 3) * .12;
    const tip = [plantPos[0]+Math.cos(angle)*spread,.57+(i%5)*.11,plantPos[2]+Math.sin(angle)*spread];
    between([plantPos[0],.25,plantPos[2]],tip,.014,leaves[0]);
    const leaf = ellipse(tip,[.125,.24,.046],leaves[i%3]);
    leaf.rotation.set(Math.sin(angle)*.68,angle,Math.cos(angle)*.74);
  }

  const chair = new T.Group();
  scene.add(chair);
  const back = box([0,1.13,-.30],[1.77,1.84,.49],chairCloth,chair,.213);
  back.rotation.x = -.105;
  const pad = box([0,1.14,-.011],[1.47,1.56,.31],cushionCloth,chair,.15);
  pad.rotation.x = -.105;
  box([0,.57,.27],[1.62,.34,1.19],chairCloth,chair,.13);
  box([0,.72,.315],[1.52,.25,1.14],cushionCloth,chair,.103);
  for (const side of [-1,1]) {
    const arm = box([side*.837,.89,.26],[.32,.39,1.18],chairCloth,chair,.134);
    arm.rotation.z = side * -.048;
    for (const z of [-.25,.69]) between([side*.69,.103,z],[side*.62,.44,z],.05,timber,chair);
  }

  const person = new T.Group();
  scene.add(person);
  const torso = new T.Group();
  person.add(torso);
  const torsoContour = [[.24,.90],[.33,.94],[.36,1.005],[.36,1.16],[.407,1.39],[.37,1.51],[.23,1.57],[.161,1.61]];
  const upperBody = mesh(new T.LatheGeometry(torsoContour.map(([radius,y]) => new T.Vector2(radius,y)),36), sweater, [0,0,.24], torso);
  upperBody.scale.z = .71;
  cylinder([0,1.62,.26],.113,.13,.245,skin,torso);
  const collar = mesh(new T.TorusGeometry(.159,.019,8,36),hem,[0,1.594,.255],torso);
  collar.rotation.x = Math.PI / 2;
  collar.scale.y = .79;
  ellipse([0,.908,.29],[.363,.13,.27],pants,person);

  const restingArms = new T.Group();
  const holdingArms = new T.Group();
  torso.add(restingArms,holdingArms);
  for (const side of [-1,1]) {
    const hip = [side*.18,.92,.42];
    const knee = [side*.227,.80,.968];
    const ankle = [side*.25,.19,.921];
    between(hip,knee,.143,pants,person);
    between(knee,ankle,.119,pants,person,1.02);
    const foot = ellipse([side*.247,.098,.962],[.119,.083,.225],shoes,person);
    foot.rotation.y = side*.11;
    ellipse([side*.247,.051,.959],[.124,.04,.233],timber,person);
    const shoulder = [side*.352,1.403,.23];
    const elbow = [side*.468,.982,.39];
    const wrist = [side*.297,.992,.812];
    const chestWrist = [side*.208,1.155,.73];
    between(shoulder,elbow,.103,sweater,restingArms);
    between(elbow,wrist,.084,sweater,restingArms);
    between(shoulder,[side*.49,1.055,.43],.105,sweater,holdingArms);
    between([side*.49,1.055,.43],chestWrist,.084,sweater,holdingArms);
    between([side*.316,.993,.764],[side*.296,.991,.803],.074,hem,restingArms);
    between([side*.24,1.147,.699],chestWrist,.071,hem,holdingArms);
    const hand = ellipse([side*.29,.978,.873],[.064,.041,.092],skin,restingArms);
    hand.rotation.y = side*.149;
    ellipse([side*.245,.987,.863],[.028,.027,.039],skinLight,restingArms);
    const raised = ellipse([side*.182,1.16,.785],[.062,.081,.038],skin,holdingArms);
    raised.rotation.z = side*.44;
  }

  const head = new T.Group();
  head.position.set(0,1.885,.267);
  torso.add(head);
  const faceGeometry = new T.SphereGeometry(1,hardware ? 34 : 24,hardware ? 24 : 20);
  const vertices = faceGeometry.getAttribute("position");
  const vertexColors = [];
  const faceTone = new T.Color("#d99b7f");
  const beardTone = new T.Color("#704d50");
  for (let i=0;i<vertices.count;i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const jawTaper = y < -.22 ? 1 + .21*(y+.22) : 1;
    vertices.setXYZ(i,x*.236*jawTaper,y*.292,z*.217+Math.max(0,-y)*.034);
    const beardLine = -.47 + .19*Math.min(1,Math.abs(x)*2.1);
    const coverage = Math.min(1,Math.max(0,(beardLine-y)*7)) * Math.min(1,Math.max(0,z*4));
    const tint = faceTone.clone().lerp(beardTone,coverage);
    vertexColors.push(tint.r,tint.g,tint.b);
  }
  faceGeometry.setAttribute("color",new T.Float32BufferAttribute(vertexColors,3));
  faceGeometry.computeVertexNormals();
  mesh(faceGeometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.79}),[0,0,0],head);
  for (const side of [-1,1]) {
    ellipse([side*.222,-.025,-.014],[.037,.067,.039],skin,head);
    ellipse([side*.239,-.026,.018],[.013,.044,.011],skinWarm,head);
  }

  const capGeo = new T.SphereGeometry(1,32,18,0,Math.PI*2,0,1.58);
  const cap = mesh(capGeo,hair,[0,.075,-.021],head);
  cap.scale.set(.243,.25,.225);
  for (const side of [-1,1]) {
    ellipse([side*.202,.095,-.031],[.043,.133,.17],hair,head);
    ellipse([side*.215,.071,.091],[.027,.063,.032],greyHair,head);
    ellipse([side*.197,.13,.117],[.05,.076,.058],hairLight,head);
    ellipse([side*.205,-.05,.08],[.031,.057,.063],hairLight,head);
  }
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.55)*.039;
    const y = .219 + .034*Math.cos(i*.51);
    const lock = ellipse([x,y,.118+.043*Math.cos(i*.35)],[.086,.072,.089],i%3===0?hairLight:hair,head);
    lock.rotation.z = -.36 + .063*i;
  }

  const whites = new T.Group();
  const closedEyes = new T.Group();
  const brows = [];
  head.add(whites,closedEyes);
  const white = standard("#f2ded4");
  const iris = standard("#596964");
  const pupil = standard("#25212a");
  const reflected = new T.MeshBasicMaterial({color:"#faf0d7"});
  const lip = standard("#854c50");
  function arc(start, middle, end, thickness, material, parent) {
    const points = [start,middle,end].map(p=>new T.Vector3(...p));
    const curve = new T.QuadraticBezierCurve3(...points);
    return mesh(new T.TubeGeometry(curve,10,thickness,6,false),material,[0,0,0],parent,false);
  }

  for (const side of [-1,1]) {
    const x = side*.091;
    ellipse([x,.019,.19],[.048,.023,.028],white,whites,false);
    ellipse([x-side*.004,.02,.215],[.018,.021,.009],iris,whites,false);
    ellipse([x-side*.004,.02,.222],[.009,.013,.005],pupil,whites,false);
    ellipse([x-.005,.028,.227],[.004,.005,.003],reflected,whites,false);
    arc([x-.046,.015,.21],[x,.009,.222],[x+.046,.016,.208],.006,greyHair,closedEyes);
    brows.push(arc([x-.046,.065,.201],[x,.091,.216],[x+.045,.074,.2],.013,hair,head));
  }
  ellipse([0,-.043,.203],[.039,.074,.044],skin,head);
  ellipse([0,-.078,.23],[.048,.035,.038],skinLight,head);
  for (const side of [-1,1]) {
    ellipse([side*.025,-.097,.237],[.013,.008,.008],skinWarm,head);
  }
  const smile = arc([-.054,-.145,.2],[0,-.165,.221],[.054,-.145,.2],.008,lip,head);
  const quietMouth = arc([-.045,-.153,.204],[0,-.153,.224],[.046,-.152,.204],.008,lip,head);

  const heartShape = new T.Shape();
  heartShape.moveTo(0,-.29);
  heartShape.bezierCurveTo(-.11,-.19,-.37,-.055,-.36,.128);
  heartShape.bezierCurveTo(-.35,.336,-.117,.381,0,.198);
  heartShape.bezierCurveTo(.117,.381,.35,.336,.36,.128);
  heartShape.bezierCurveTo(.37,-.055,.11,-.19,0,-.29);
  const heart = mesh(new T.ExtrudeGeometry(heartShape,{depth:.105,bevelEnabled:true,bevelThickness:.055,bevelSize:.038,curveSegments:22,bevelSegments:6}),standard("#b84d63"),[tableX-.015,.883,tableZ-.04]);
  const pig = new T.Group();
  pig.position.set(tableX-.01,.83,tableZ+.01);
  pig.rotation.y = .16;
  scene.add(pig);
  const pigPink = standard("#e3a0a9");
  const pigNose = standard("#d17e8e");
  ellipse([0,-.055,0],[.18,.19,.145],pigPink,pig);
  ellipse([0,.126,.018],[.159,.146,.13],pigPink,pig);
  ellipse([0,.07,.111],[.078,.056,.055],pigNose,pig);
  for (const side of [-1,1]) {
    const ear = ellipse([side*.108,.229,.006],[.046,.084,.032],pigPink,pig);
    ear.rotation.z = side * -.45;
    ellipse([side*.063,.145,.131],[.014,.016,.009],pupil,pig,false);
    ellipse([side*.028,.072,.164],[.009,.008,.004],lip,pig,false);
    ellipse([side*.112,-.174,.079],[.054,.058,.065],pigPink,pig);
  }

  const auraMaterial = new T.ShaderMaterial({
    transparent:true,
    depthWrite:false,
    blending:T.AdditiveBlending,
    side:T.DoubleSide,
    uniforms:{
      tint:{value:new T.Color("#b08bf6")},
      accent:{value:new T.Color("#684ab2")},
      time:{value:0},
      opacity:{value:0}
    },
    vertexShader:`
      varying vec2 at;
      void main() {
        at = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader:`
      uniform vec3 tint;
      uniform vec3 accent;
      uniform float time;
      uniform float opacity;
      varying vec2 at;
      void main() {
        vec2 p = (at - vec2(.5,.52))*2.0;
        p.x += .048*sin(p.y*8.0-time*.85);
        float r = length(p*vec2(1.08,.93));
        float w = .045*sin(8.0*p.y+time*.8) + .022*sin(p.x*24.0-time);
        float glow = (1.0 - smoothstep(.34,.95,r+w))*.44;
        float rim = (1.0 - smoothstep(.055,.25,abs(r-.55+w)))*.21;
        float edge = 1.0 - smoothstep(.63,1.0,r);
        vec3 hue = mix(tint,accent,smoothstep(.22,.80,r) * .78);
        gl_FragColor = vec4(hue,(glow+rim)*edge*opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const aura = mesh(new T.PlaneGeometry(3.57,3.54),auraMaterial,[0,1.296,-.03],scene,false);

  const welcome = { mood:"welcome", session:null, aura:[], props:null };
  let view = welcome;
  const targetTint = new T.Color("#b08bf6");
  const targetAccent = new T.Color("#684ab2");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const resize = () => {
    if (!element.clientWidth || !element.clientHeight) return;
    camera.aspect = element.clientWidth / element.clientHeight;
    camera.fov = camera.aspect < 1 ? 43 : 39;
    camera.updateProjectionMatrix();
    renderer.setSize(element.clientWidth,element.clientHeight,false);
    if (!hardware) renderer.render(scene,camera);
  };
  new ResizeObserver(resize).observe(element);
  resize();

  function update(next) {
    view = next;
    person.visible = next.mood !== "birthday";
    aura.visible = Boolean(next.aura?.length);
    const primary = GAME.aura[next.aura?.[0]];
    const secondary = GAME.aura[next.aura?.[1]];
    if (primary) {
      targetTint.set(primary.color);
      targetAccent.set(secondary?.color || primary.dark);
    }
    const embraces = next.props === "embrace" && next.mood === "playing";
    restingArms.visible = !embraces;
    holdingArms.visible = embraces;
    heart.visible = next.session === "heart" || next.mood === "birthday";
    pig.visible = next.session === "heart" && next.mood === "success";
    if (embraces) {
      heart.position.set(0,1.17,.648);
      heart.scale.setScalar(.78);
      heart.rotation.set(-.21,0,.055);
    } else {
      heart.position.set(next.mood === "birthday" ? -.39 : tableX-.035,.866,tableZ-.065);
      heart.scale.setScalar(.63);
      heart.rotation.set(.02,-.09,-.105);
    }
    const sunlit = next.mood === "success" || next.mood === "birthday";
    windowView.map = sunlit ? dawnWindow : darkWindow;
    key.intensity = sunlit ? 2.62 : 2.2;
    smile.visible = next.mood === "welcome" || next.mood === "success" ||
      (next.mood === "playing" && next.first);
    quietMouth.visible = !smile.visible;
    if (!hardware || reduceMotion.matches) {
      whites.visible = true;
      closedEyes.visible = false;
      auraMaterial.uniforms.tint.value.copy(targetTint);
      auraMaterial.uniforms.accent.value.copy(targetAccent);
      auraMaterial.uniforms.opacity.value = primary ? 1 : 0;
      renderer.render(scene,camera);
    }
  }

  let previous = 0;
  let frameStart;
  function animate(now) {
    requestAnimationFrame(animate);
    if (element.hidden || document.hidden || now - previous < 30) return;
    previous = now;
    frameStart ??= now;
    const seconds = reduceMotion.matches ? 0 : (now-frameStart)/1000;
    const phase = seconds % 5.9;
    const isBlink = !reduceMotion.matches && phase > 5.66 && phase < 5.79;
    whites.visible = !isBlink;
    closedEyes.visible = isBlink;
    torso.scale.y = 1 + .007*Math.sin(seconds*1.65);
    const nod = view.mood === "success" ? .042 : 0;
    head.rotation.x = nod + .022*Math.sin(seconds*.89);
    head.rotation.y = .032*Math.sin(seconds*.76);
    const wary = view.aura?.[0] === "amber" ? .009 : 0;
    brows.forEach((brow,i) => { brow.position.y = i===0 ? wary : wary*.43; });
    auraMaterial.uniforms.time.value = seconds;
    auraMaterial.uniforms.tint.value.lerp(targetTint,.1);
    auraMaterial.uniforms.accent.value.lerp(targetAccent,.1);
    auraMaterial.uniforms.opacity.value += ((aura.visible ? 1 : 0) - auraMaterial.uniforms.opacity.value)*.16;
    renderer.render(scene,camera);
  }
  update(welcome);
  if (hardware) requestAnimationFrame(animate);
  return { update };
}

function createStillRoom(element) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const evening = panorama(false);
  const dawn = panorama(true);
  canvas.setAttribute("aria-hidden","true");
  element.append(canvas);
  element.dataset.renderMode = "still";
  let view = {mood:"welcome"};

  function redraw() {
    const dpr = Math.min(window.devicePixelRatio || 1,1.65);
    const width = element.clientWidth, height = element.clientHeight;
    if (!width || !height || !ctx) return;
    canvas.width = width*dpr;
    canvas.height = height*dpr;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const background = ctx.createLinearGradient(0,0,width,height);
    background.addColorStop(0,"#31283f");
    background.addColorStop(1,"#191827");
    ctx.fillStyle = background;
    ctx.fillRect(0,0,width,height);
    const bright = view.mood === "birthday" || view.mood === "success";
    const scale = height/486;
    ctx.translate(width/2,height*.65);
    ctx.scale(scale,scale);
    ctx.fillStyle = "#604747";
    ctx.fillRect(-408,-255,239,210);
    ctx.drawImage(bright ? dawn : evening,-400,-247,223,194);
    ctx.fillRect(-292,-247,6,194);
    const color = GAME.aura[view.aura?.[0]]?.color;
    if (color) {
      const glow = ctx.createRadialGradient(0,-22,35,0,-22,180);
      glow.addColorStop(0,color+"d0");
      glow.addColorStop(1,color+"00");
      ctx.fillStyle = glow;
      ctx.fillRect(-182,-204,364,366);
    }
    const round = (x,y,w,h,r,c) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(x,y,w,h,r);
      ctx.fill();
    };
    const oval = (x,y,rx,ry,c) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
      ctx.fill();
    };
    round(-119,-99,238,235,58,"#73495e");
    round(-124,51,248,81,39,"#87586b");
    ctx.fillStyle = "#d5a77f";
    ctx.fillRect(183,-112,5,205);
    round(155,-153,62,47,10,"#f2bd92");
    if (view.mood === "birthday") return;
    round(-66,-4,132,126,37,"#476f77");
    round(-63,87,126,93,26,"#363d54");
    oval(0,-53,43,54,"#db9e82");
    oval(0,-83,45,28,"#4c3b42");
    oval(-15,-53,3.3,4,"#3d333a");
    oval(15,-53,3.3,4,"#3d333a");
    oval(1,-34,11,2.4,"#8d5359");
    if (view.props === "embrace") {
      ctx.fillStyle = "#bf5a70";
      ctx.beginPath();
      ctx.moveTo(0,78);
      ctx.bezierCurveTo(-71,28,-34,3,0,30);
      ctx.bezierCurveTo(32,3,72,29,0,78);
      ctx.fill();
    }
  }
  new ResizeObserver(redraw).observe(element);
  redraw();
  return { update(next) { view = next; redraw(); } };
}
