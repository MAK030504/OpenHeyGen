/** Parse into data first. Neither the editor nor the embedded preview receives user HTML. */
import {parseFragment,serialize,type DefaultTreeAdapterTypes} from 'parse5';
import {FRAME_SIZE,type Aspect,type ShapeElement,type TextElement} from '@openheygen/contracts';
import {layerFrame} from '@openheygen/studio-core';
import {motionDirection} from './directions.ts';

export const examples = [
  {name:'Field guide',html:`<div data-motion="slide in" style="left:6%;top:59%;width:65%;height:30%;background-color:#102d3d"></div>
<h1 data-start="8%" data-motion="rise" style="left:10%;top:61%;width:56%;height:15%;color:#fff8df">Birds of the estuary</h1>
<p data-start="16%" data-motion="fade in" style="left:10%;top:76%;width:56%;height:9%;color:#8ae9bd">A walk through the salt marsh</p>`},
  {name:'Two stops',html:`<div style="left:10%;top:18%;width:80%;height:2%;background-color:#99cfff"></div>
<div data-motion="move right 74% linear" style="left:10%;top:14%;width:6%;height:10%;background-color:#ffb54a;border-radius:50%"></div>
<h1 data-end="50%" data-motion="fade out" style="left:8%;top:28%;width:84%;height:18%;text-align:center">From the bay</h1>
<h1 data-start="50%" data-motion="fade in" style="left:8%;top:28%;width:84%;height:18%;text-align:center">To the headland</h1>`},
] as const;
const styleNames=new Set(['left','top','width','height','background-color','color','font-size','font-weight','text-align','opacity','border-radius','position']);
const attrs=new Set(['style','data-start','data-end','data-motion','data-name']);
const elements=new Set(['div','span','p','h1','h2']);
const styles=(style:string)=>{
  const result=new Map<string,string>();
  for(const entry of style.split(';')){
    if(!entry.trim())continue;
    const [name,value,...other]=entry.split(':').map(s=>s.trim().toLowerCase());
    if(!name||!value||other.length||!styleNames.has(name))throw Error('Use only the layout and type controls listed in Supported HTML.');
    result.set(name,value);
  }
  if(result.has('position')&&result.get('position')!=='absolute')throw Error('Use absolute positioning or omit position.');
  return result;
};
function portion(raw:string|undefined,fallback:number){
  if(raw===undefined)return fallback;
  if(!/^(?:\d+|\d*\.\d+)%$/.test(raw)||parseFloat(raw)>100)throw Error('Choose a percentage between 0% and 100%.');
  return parseFloat(raw)/100;
}
function color(raw:string){
  if(!/^#[a-f\d]{6}$/i.test(raw))throw Error('Use a six-digit hex colour like #1d4560.');
  return raw;
}
type Part=TextElement|ShapeElement;
function convert(el:DefaultTreeAdapterTypes.Element,index:number):Part{
  const tag=el.tagName;
  if(!elements.has(tag)||el.attrs.some(a=>!attrs.has(a.name)))throw Error('Use simple text or shape tags. Remove links, scripts, images and other attributes.');
  if(el.childNodes.some(n=>!('value' in n)))throw Error('Use separate layers without nested tags.');
  const text=el.childNodes.map(n=>'value' in n?n.value:'').join('').replace(/\s+/g,' ').trim();
  if(text.length>600)throw Error('Keep each text layer under 601 characters.');
  const attr=(name:string)=>el.attrs.find(a=>a.name===name)?.value;
  const css=styles(attr('style')??'');
  const from=portion(attr('data-start'),0),to=portion(attr('data-end'),1);
  const opacity=Number(css.get('opacity')??1);
  if(from>=to)throw Error('The layer end must follow its start.');
  if(!Number.isFinite(opacity)||opacity<0||opacity>1)throw Error('Choose opacity between 0 and 1.');
  const direction=attr('data-motion');
  const motion=direction?motionDirection(direction):{};
  if(!motion)throw Error('Use a known motion such as “fade in” or “move right 20%”.');
  const common={
    id:'part-'+index,name:(attr('data-name')?.trim()||text||'Shape '+(index+1)).slice(0,80),
    x:portion(css.get('left'),.08),y:portion(css.get('top'),.15),
    w:portion(css.get('width'),.84),h:portion(css.get('height'),.18),opacity,from,to,...motion,
  };
  if(common.w<=0||common.h<=0)throw Error('Width and height must be positive.');
  const background=css.get('background-color');
  if(!text){
    if(tag!=='div')throw Error('Enter some text or use an empty div for a shape.');
    const radius=css.get('border-radius');
    if(radius!==undefined&&radius!=='50%')throw Error('Only 50% round corners are supported on shapes.');
    return {...common,type:'shape',shape:radius?'circle':'rect',color:color(background??'#1d4560')};
  }
  const font=css.get('font-size')??(tag==='h1'?'60px':tag==='h2'?'46px':'32px');
  const size=parseFloat(font);
  if(!/^\d+px$/.test(font)||size<8||size>260)throw Error('Choose a font size from 8px to 260px.');
  const weight=Number(css.get('font-weight')??(tag.startsWith('h')?800:400));
  if(weight!==400&&weight!==600&&weight!==800)throw Error('Use 400, 600 or 800 for font weight.');
  const align=css.get('text-align')??'left';
  if(!['left','center','right'].includes(align))throw Error('Align text left, center or right.');
  return {...common,type:'text',text,size,weight,align:align as TextElement['align'],font:'Studio',
    color:color(css.get('color')??'#ffffff'),...(background&&{background:color(background)})};
}

export function parseComposition(source:string):Part[]{
  if(source.length>16000)throw Error('Keep the composition under 16,001 characters.');
  const parsed=parseFragment(source,{onParseError:()=>{throw Error('Check the HTML syntax.');}});
  const layers:Part[]=[];
  for(const node of parsed.childNodes){
    if('value' in node&&!node.value.trim())continue;
    if(!('tagName' in node))throw Error('Put each line of text inside its own tag.');
    if(layers.length>=24)throw Error('Use up to 24 layers in one composition.');
    try{layers.push(convert(node,layers.length));}
    catch(e){throw Error('Layer '+(layers.length+1)+' — '+(e as Error).message);}
  }
  if(!layers.length)throw Error('Add a title or shape to start.');
  return layers;
}

const escape=(text:string)=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
/** A standalone, script-free preview. Every style value is generated from the parsed layout. */
export function previewDocument(parts:Part[],aspect:Aspect,seconds:number){
  const style=['*{box-sizing:border-box}body{margin:0;background:#101018;overflow:hidden;font-family:sans-serif}div{display:flex;position:absolute;align-items:center;overflow:hidden;overflow-wrap:anywhere}'];
  const body=parts.map((p,i)=>{
    const key='move'+i;
    const steps=Array.from({length:101},(_,percent)=>{
      const at=percent/100;
      const effect=layerFrame(p,(at-p.from)*seconds,(p.to-p.from)*seconds);
      return percent+'%{opacity:'+(at<p.from||at>=p.to&&p.to<1?0:effect.alpha.toFixed(4))+
        ';transform:translate('+(100*effect.x).toFixed(3)+'vw,'+(100*effect.y).toFixed(3)+'vh) scale('+effect.scale.toFixed(4)+')}';
    });
    const text=p.type==='text';
    style.push('@keyframes '+key+'{'+steps.join('')+'}');
    style.push('#p'+i+'{left:'+100*p.x+'%;top:'+100*p.y+'%;width:'+100*p.w+'%;height:'+100*p.h+'%;animation:'+key+' '+Math.max(.1,seconds)+'s linear infinite;'+
      (text?'color:'+p.color+';background:'+(p.background??'transparent')+';font-size:'+p.size*100/FRAME_SIZE[aspect].width+'vw;font-weight:'+p.weight+
       ';text-align:'+p.align+';justify-content:'+({left:'start',center:'center',right:'end'}[p.align]):
       'background:'+p.color+';border-radius:'+(p.shape==='circle'?'50%':'0'))+'}');
    return '<div id="p'+i+'">'+(text?escape(p.text):'')+'</div>';
  });
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';base-uri 'none';form-action 'none'"><title>Studio composition</title><style>${style.join('')}</style><body>${body.join('')}</body></html>`;
}

/** Replace a title while retaining the supported markup and timings around it. */
export function editText(source:string,index:number,value:string){
  const fragment=parseFragment(source);
  const el=fragment.childNodes.filter(n=>'tagName' in n)[index];
  const node=el?.childNodes[0];
  if(!node||!('value' in node))throw Error('Choose a text layer.');
  node.value=value;
  return serialize(fragment);
}

/** Strip any ignored document wrappers before writing a standalone source fragment. */
export function sourceFragment(source:string){
  parseComposition(source);
  const html=serialize(parseFragment(source));
  parseComposition(html);
  return html;
}
