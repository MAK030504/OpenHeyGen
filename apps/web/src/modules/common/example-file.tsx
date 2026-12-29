import { Button, Notice } from '@openheygen/ui-theme';
import { useTask } from '../../pages/common/use-task.ts';
import { examplePicture } from './example-picture.ts';

async function clip(signal:AbortSignal) {
  const response=await fetch(import.meta.env.BASE_URL+'showcase/postcard.mp4',{signal});
  if (!response.ok) throw Error('Could not load the example. Try again or open your own file.');
  return response.blob();
}

/** Both examples ship with the app. Loading one uses the same path as a user upload. */
export function ExampleFile({load,photo=false}:{load:(blob:Blob,name:string)=>unknown;photo?:boolean}) {
  const task=useTask();
  const open=()=>void task.run(async({signal})=>{
    const blob=photo?await examplePicture(import.meta.env.BASE_URL+'showcase/hero-ocean.avif',signal):await clip(signal);
    signal.throwIfAborted();
    await load(blob,photo?'Ocean example.jpg':'Postcard example.mp4');
  });
  return <><Button disabled={task.busy} onClick={open}>{photo?'Try a sample photo':'Try a sample clip'}</Button>
    {task.error && <Notice tone="danger">{task.error}</Notice>}</>;
}
