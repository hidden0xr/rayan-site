import * as THREE from 'https://esm.sh/three@0.186.0';
import {GLTFLoader} from 'https://esm.sh/three@0.186.0/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'https://esm.sh/three@0.186.0/examples/jsm/libs/meshopt_decoder.module.js';

// Microsoft Rocketbox Business male 01, MIT; converted by InterviewFlowAI.
// The model is a representative, not a scan or likeness of Rayan.
const MODEL='https://cdn.jsdelivr.net/npm/@interviewflowai/talking-avatar@0.3.0/dist/avatars/male.glb';
export async function mountHuman(host, {signal}={}){
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.2;
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(32,1,.01,100);
  scene.add(new THREE.HemisphereLight(0xf6f2e8,0x4d5768,2.4));
  const key=new THREE.DirectionalLight(0xfff0db,3.2); key.position.set(2,3,4);scene.add(key);
  const rim=new THREE.DirectionalLight(0xd3e8ff,1.7);rim.position.set(-3,2,-2);scene.add(rim);
  const pivot=new THREE.Group();scene.add(pivot);
  let disposed=false,frame=0,mode='ready', speaking=false,word='',wordAt=0,model=null,resize=null,last=0;
  const morphs=[], reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function dispose(){
    if(disposed)return;disposed=true;cancelAnimationFrame(frame);resize?.disconnect();
    document.removeEventListener('visibilitychange',visibility);
    scene.traverse(o=>{o.geometry?.dispose();for(const m of (Array.isArray(o.material)?o.material:o.material?[o.material]:[])){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose();}});
    renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
  }
  function layout(){if(disposed)return;const w=host.clientWidth||300,h=host.clientHeight||300;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  function visibility(){if(document.hidden){cancelAnimationFrame(frame);frame=0;}else if(!frame&&!disposed)frame=requestAnimationFrame(draw);}
  const keys=(names)=>morphs.flatMap(({dict,weights})=>Object.entries(dict).filter(([n])=>names.some(s=>n.toLowerCase().includes(s))).map(([,i])=>[weights,i]));
  let blink=[],jaw=[],round=[],brow=[];
  const animate=(group,v)=>{for(const [a,i] of group)a[i]+=(v-a[i])*.28;};
  function draw(now){
    frame=0;if(disposed||document.hidden)return;
    if(now-last>=32||reduced){last=now;const s=now*.001;
       const thinking=mode==='thinking'||mode==='writing';
       pivot.rotation.y=reduced?0:Math.sin(s*.51)*.027+(thinking?.055:0);
       pivot.rotation.z=reduced?0:Math.sin(s*.67)*.012;
       pivot.rotation.x=reduced?0:Math.sin(s*.73)*.014;
       const blinkValue=reduced?0:Math.max(0,1-Math.abs((s%5.2)-4.9)*13);
       animate(blink,blinkValue);animate(brow,thinking?.23:.03);
       const elapsed=now-wordAt,active=speaking&&!reduced&&elapsed<500;
       const amount=active?Math.max(0,.31+.24*Math.sin(elapsed*.045)):0;
       animate(jaw,amount);animate(round,active&&/[ouوُ]/i.test(word)?.23:0);
       renderer.render(scene,camera);
    }
    if(!reduced||speaking)frame=requestAnimationFrame(draw);
  }
  signal?.addEventListener('abort',dispose,{once:true});
  try{
    const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf=await loader.loadAsync(MODEL);if(disposed){gltf.scene.traverse(o=>{o.geometry?.dispose();});throw new Error('closed');}
    model=gltf.scene;const bounds=new THREE.Box3().setFromObject(model), size=bounds.getSize(new THREE.Vector3()), center=bounds.getCenter(new THREE.Vector3());
    // Full body model: crop to a portrait, centered at upper chest/head.
    const height=size.y;model.position.sub(center);pivot.add(model);
    const faceCenter=height*.405;
    camera.position.set(0,faceCenter,height*.48);camera.lookAt(0,faceCenter,0);
    // Portrait composition crops the rest-pose arms and places eyes in the upper third.
    model.traverse(o=>{if(o.isMesh&&o.morphTargetDictionary)morphs.push({dict:o.morphTargetDictionary,weights:o.morphTargetInfluences});});
    blink=keys(['eyeblink','blink_l','blink_r','blinkleft','blinkright']);
    jaw=keys(['jawopen','viseme_aa','ae_aa']);round=keys(['mouthpucker','viseme_o','viseme_u']);brow=keys(['browinnerup','browouterup']);
    host.replaceChildren(renderer.domElement);resize=new ResizeObserver(layout);resize.observe(host);layout();
    document.addEventListener('visibilitychange',visibility);draw(performance.now());
    return {state(value){mode=value;if(reduced&&!frame)draw(performance.now());},speech(value){speaking=value;wordAt=performance.now();if(!frame&&speaking)frame=requestAnimationFrame(draw);},boundary(value){word=value;wordAt=performance.now();},dispose};
  }catch(e){dispose();throw e;}
}