import variant from '@jitl/quickjs-singlefile-cjs-release-sync';
import { newQuickJSWASMModuleFromVariant, shouldInterruptAfterDeadline } from 'quickjs-emscripten-core';

// Each run has a fresh interpreter, without any native bridge, browser object or module loader.
self.onmessage = async ({ data }: MessageEvent<string>) => {
  try {
    const engine = await newQuickJSWASMModuleFromVariant(variant);
    const code = interpreter + '(' + JSON.stringify(data) + ')';
    const result = engine.evalCode(code, {
      memoryLimitBytes: 16 * 1024 * 1024,
      maxStackSizeBytes: 512 * 1024,
      shouldInterrupt: shouldInterruptAfterDeadline(Date.now() + 1500),
    });
    if (typeof result !== 'string') throw Error('Sortie inattendue.');
    self.postMessage({ result });
  } catch (e) {
    self.postMessage({ error: String(e).slice(0, 1000) });
  }
};

const interpreter = String.raw`(function(source){
  const lines=[];
  let length=0;
  function show(value){
    if(typeof value==='string') return value;
    try{return JSON.stringify(value)??String(value);}catch{return String(value);}
  }
  function log(...args){
    const line=args.map(show).join(' ');
    length+=line.length+1;
    if(length>64000)throw Error('Sortie trop longue.');
    lines.push(line);
  }
  Object.assign(globalThis,{console:{log,info:log,warn:log,error:log}});
  const value=(0,eval)(source);
  if(value!==undefined) log(value);
  return lines.join('\n')||'Exécution terminée.';
})`;
