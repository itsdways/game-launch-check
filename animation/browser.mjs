import { AnimationMixer, LoopOnce } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function sample({clip, targets, times}) {
  const {scene, animations}=await new GLTFLoader().loadAsync('/model');
  const matches=animations.filter(a=>a.name===clip);
  if(matches.length!==1) throw new Error('Expected exactly one matching clip; found '+matches.length);
  const nodes=Object.keys(targets).map(name=>{
    const found=[];
    scene.traverse(n=>{if(n.name===name)found.push(n);});
    if(found.length!==1) throw new Error('Expected one node named '+name+'; found '+found.length);
    return found[0];
  });
  const mixer=new AnimationMixer(scene);
  const action=mixer.clipAction(matches[0]);
  action.setLoop(LoopOnce,1);
  action.clampWhenFinished=true;
  const actual={};
  for(const target of Object.keys(targets)) Object.defineProperty(actual,target,{value:[],enumerable:true});
  for(const time of times) {
    if (time>action.getClip().duration+1e-6) throw new Error('Sample time exceeds clip duration');
    action.reset().play();
    mixer.setTime(time);
    nodes.forEach((node,i)=>actual[Object.keys(targets)[i]].push(node.position.toArray()));
  }
  return {runtime:'Three.js GLTFLoader + AnimationMixer',duration:action.getClip().duration,actual};
}
